import BaseCustomElement from "./BaseCustomElement"

/**
 * Captures the browser metrics that Brut can record as OpenTelemetry spans and
 * sends them to a Brut app, where they are joined up with the trace of the
 * server request that generated this page.
 *
 * The element sends exactly one payload, the first time the page is hidden or
 * unloaded. Sending this late is deliberate: Largest Contentful Paint and
 * Cumulative Layout Shift keep changing until the visitor leaves, so anything
 * sent earlier reports numbers that are too good.
 *
 * ### What is captured
 *
 * Whatever the browser supports. Not all browsers report all of these, and the
 * element will send what it has:
 *
 * * Navigation Timing, as the `browser.documentLoad` span, which includes a
 *   child `browser.documentFetch` span for the document request itself
 * * Time to First Byte, a `navigation.responseStart - navigation.requestStart`
 *   attribute of that child span
 * * The phases of the page load that Navigation Timing can break out (parsing,
 *   deferred scripts, subresources), as duration attributes of the
 *   `browser.documentLoad` span, plus a `domContentLoaded` event marking where
 *   the blocking scripts finished
 * * Paint Timing: `first-paint` and `first-contentful-paint`, as events
 * * Largest Contentful Paint, as an event with attributes describing the
 *   element that was painted
 * * Cumulative Layout Shift, as a single event with the running total
 * * Event Timing (interactions), as `browser.interaction` spans
 *
 * ### Durations vs. timestamps
 *
 * The Performance API reports everything relative to `performance.timeOrigin`,
 * whereas OpenTelemetry wants epoch milliseconds, as integers. This element
 * converts to epoch milliseconds when building the payload. Clock drift between
 * the browser and the server means those absolute times won't line up perfectly
 * with server spans, but the durations will be accurate.
 *
 * ### Where the payload goes
 *
 * The payload is a JSON document whose format is described by
 * `schemas/browser-instrumentation.schema.json` in the Brut repo. It is sent
 * with `POST` to the `url` attribute, with the W3C `traceparent` from the page's
 * `<meta name="traceparent">` in the `traceparent` header. That header is what
 * connects these spans to the server's trace, and it is why this element uses
 * `fetch` instead of `navigator.sendBeacon` (which cannot set headers).
 *
 * Because nothing can be sent without both of those, the element collects no
 * metrics at all when either one is missing.
 *
 * ### Resources
 *
 * Each browser is its own OpenTelemetry resource, so the payload names it:
 * `service.name` is `browser-«id»`, where the id is kept in `localStorage` so that
 * every page load in the same browser reports the same resource. Brut's
 * fallback name ("«app id»-browser") is only used for clients that send no
 * resource at all.
 *
 * The only other resource attributes are the user agent and the browser's
 * language. `navigator.userAgentData` and `navigator.deviceMemory` would report
 * platform, mobile-ness, brands, and device memory, but WebKit has blocked/opposed
 * both and Mozilla has no plans for either, so this element doesn't use them. What
 * is sent is the same for every browser.
 *
 * @attr {string} url - where to send the payload, e.g. `"/__brut/instrumentation"`.
 *                      If missing, nothing is sent and a warning is logged.
 *
 * @customElement blok-instrumentation
 * @example
 * <head>
 *   <!-- Rendered by Brut::FrontEnd::Components::Traceparent -->
 *   <meta name="traceparent" content="00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01">
 *   <blok-instrumentation url="/__brut/instrumentation"></blok-instrumentation>
 * </head>
 */
export default class Instrumentation extends BaseCustomElement {
  static tagName = "blok-instrumentation"
  static observedAttributes = [
    "show-warnings",
    "url",
  ]

  // Version of the payload contract Brut's InstrumentationHandler understands.
  // Not semver: only the major version is part of the string, and the server
  // ignores payloads whose version it doesn't recognize.
  static schemaVersion = "blok-instrumentation/v1"

  // Interactions shorter than this are ignored. 40ms is the smallest value the
  // Event Timing API will report for all event types, and keeps the payload from
  // being filled with trivial handlers.
  static interactionDurationThresholdMs = 40

  // Caps how many interaction spans are sent, to keep the payload small and under
  // the server's size limit.
  static maxInteractions = 20

  #url        = null
  #started    = false
  #sent       = false
  #observers  = []

  // Epoch milliseconds when the performance timeline started. Every Performance
  // API timestamp is relative to this, so it's needed to produce epoch ms.
  #timeOriginMs = Math.round(performance.timeOrigin || (Date.now() - performance.now()))

  #navigation             = null
  #paints                 = []
  #largestContentfulPaint = null
  #layoutShifts           = { count: 0, cumulative: 0, lastAt: null }
  #interactions           = []
  #traceparent            = null

  urlChangedCallback({newValue}) {
    this.#url = newValue
  }

  update() {
    // Metrics are page-lifetime and the observers must only be created once, no
    // matter how many times attributes change.
    if (this.#started) {
      return
    }
    // Without somewhere to send the payload, or without the trace it belongs to,
    // there is no point in collecting anything.
    if (!this.#url) {
      this.logger.warn("No 'url' attribute - not collecting instrumentation")
      return
    }
    this.#traceparent = document.querySelector('meta[name="traceparent"]')?.content
    if (!this.#traceparent) {
      this.logger.warn(
        "No <meta name='traceparent'> element and/or it contained not contents - instrumentation cannot be sent"
      )
      return
    }
    this.#started = true
    if (typeof PerformanceObserver === "undefined") {
      this.logger.warn("PerformanceObserver is not available in this browser - no instrumentation will be sent")
      return
    }
    this.#observeMetrics()

    // A page can be killed without ever firing "pagehide" (mobile browsers do this
    // to background tabs), so the first time the page is hidden wins.
    addEventListener("pagehide", this.#send)
    document.addEventListener("visibilitychange", this.#sendIfHidden)
  }

  #observeMetrics() {
    this.#navigation = this.#readNavigationTiming()

    this.#observe("paint", (entries) => {
      // Point-in-time paints: first-paint and first-contentful-paint.
      this.#paints = entries
    })

    this.#observe("largest-contentful-paint", (entries) => {
      // The browser reports a new candidate each time a larger element is
      // painted, so only the last one is Largest Contentful Paint.
      this.#largestContentfulPaint = entries[entries.length - 1]
    })

    this.#observe("layout-shift", (entries) => {
      entries.forEach( (entry) => {
        // Shifts immediately after an interaction are expected (a dropdown
        // opening, say) and are excluded from Cumulative Layout Shift.
        if (entry.hadRecentInput) {
          return
        }
        this.#layoutShifts.count      += 1
        this.#layoutShifts.cumulative += entry.value
        this.#layoutShifts.lastAt      = entry.startTime
      })
    })

    this.#observe(
      "event",
      (entries) => {
        entries.forEach( (entry) => {
          if (this.#interactions.length >= this.constructor.maxInteractions) {
            return
          }
          this.#interactions.push(entry)
        })
      },
      { durationThreshold: this.constructor.interactionDurationThresholdMs }
    )
  }

  #observe(type, callback, options = {}) {
    // Not every browser reports every entry type (Safari, in particular, has
    // historically been behind here).
    if (!(PerformanceObserver.supportedEntryTypes || []).includes(type)) {
      this.logger.info("This browser does not report '%s' performance entries - that metric will be omitted", type)
      return
    }
    const observer = new PerformanceObserver( (list) => { callback(list.getEntries()) })
    // "buffered" replays entries recorded before this element was defined. All of
    // these metrics start before any JavaScript runs, so without it we would miss them.
    observer.observe({ type, buffered: true, ...options })
    this.#observers.push(observer)
  }

  #readNavigationTiming() {
    if (!performance.getEntriesByType) {
      return null
    }
    const entries = performance.getEntriesByType("navigation")
    if (entries.length > 0) {
      return entries[0]
    }
    this.logger.warn("This browser does not report a 'navigation' performance entry - document timings will be omitted")
    return null
  }

  #sendIfHidden = () => {
    if (document.visibilityState === "hidden") {
      this.#send()
    }
  }

  #send = () => {
    // The metrics are cumulative, so a second payload would just repeat the first.
    if (this.#sent) {
      return
    }
    this.#sent = true
    fetch(this.#url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "traceparent": this.#traceparent,
      },
      body: JSON.stringify(this.#payload()),
      // Lets the request finish after the page is gone.
      keepalive: true,
    }).then( (response) => {
      if (!response.ok) {
        console.warn("Instrumentation was not accepted: %d %s", response.status, response.statusText)
      }
    }).catch( (error) => {
      console.warn("Could not send instrumentation: %o", error)
    })
  }

  #payload() {
    const spans = []
    const documentLoad = this.#documentLoadSpan()
    if (documentLoad) {
      spans.push(documentLoad)
    }
    this.#interactions.forEach( (entry) => {
      const span = this.#interactionSpan(entry)
      if (span) {
        spans.push(span)
      }
    })
    return {
      schemaVersion: this.constructor.schemaVersion,
      // Brut creates a new OpenTelemetry resource per payload, so this describes
      // the browser, not the app.
      resource: this.#resource(),
      spans: spans,
    }
  }

  #resource() {
    const resource = {
      // Each browser is its own resource with its own name. Brut only invents one
      // ("«app id»-browser") for clients that send no resource at all.
      "service.name": this.#serviceName(),
      "telemetry.sdk.name": "blok-instrumentation",
      "telemetry.sdk.language": "webjs",
      "user_agent.original": navigator.userAgent,
      "browser.language": navigator.language,
    }
    // Deliberately NOT using navigator.userAgentData (UA Client Hints) or
    // navigator.deviceMemory, even though both would give nicer attributes:
    // WebKit's position on UA Client Hints is "blocked" and on Device Memory it's
    // "oppose", and Mozilla has no plans for either. Using them would produce a
    // resource that can never be compared across browsers. Everything sent here
    // comes from APIs all three engines ship.
    return resource
  }

  #serviceName() {
    let id
    try {
      const key = "blok-instrumentation-browser-id"
      id = localStorage.getItem(key)
      if (!id) {
        id = this.#randomId()
        localStorage.setItem(key, id)
      }
    }
    catch (_) {
      // Storage is unavailable when cookies are blocked, in some private browsing
      // modes, and in sandboxed iframes. In that case this page load is its own
      // resource.
      id = this.#randomId()
    }
    return `browser-${id}`
  }

  #randomId() {
    // randomUUID requires a secure context, so fall back to something merely
    // unlikely to collide.
    return globalThis.crypto?.randomUUID?.() ?? Math.random().toString(16).slice(2)
  }

  #documentLoadSpan() {
    if (!this.#navigation) {
      return null
    }
    const navigation = this.#navigation
    const events     = []
    const spans      = []

    // loadEventEnd is 0 until the load event has fired. If we're sending before
    // that happened, "now" is the best answer available.
    const endMs = navigation.loadEventEnd > 0 ? this.#epochMs(navigation.loadEventEnd) : Date.now()

    // The document request itself, as reported by Navigation Timing. It is nested
    // inside the page load span because that is what it is part of.
    if (navigation.responseEnd > 0) {
      spans.push({
        name: "browser.documentFetch",
        kind: "client",
        start_ms: this.#epochMs(navigation.fetchStart),
        end_ms: this.#epochMs(navigation.responseEnd),
        attributes: this.#documentFetchAttributes(navigation),
      })
    }

    if (navigation.domContentLoadedEventEnd > 0) {
      events.push({
        name: "domContentLoaded",
        at_ms: this.#epochMs(navigation.domContentLoadedEventEnd),
      })
    }

    // Paints are points in time, so they are events rather than spans.
    this.#paints.forEach( (paint) => {
      events.push({
        name: paint.name,
        at_ms: this.#epochMs(paint.startTime),
      })
    })

    if (this.#largestContentfulPaint) {
      events.push({
        name: "largest-contentful-paint",
        at_ms: this.#epochMs(this.#largestContentfulPaint.startTime),
        attributes: this.#largestContentfulPaintAttributes(this.#largestContentfulPaint),
      })
    }

    if (this.#layoutShifts.count > 0) {
      // Cumulative Layout Shift accumulates over the life of the page, so it is
      // reported once as an event at the time of the last shift seen.
      events.push({
        name: "cumulative-layout-shift",
        at_ms: this.#epochMs(this.#layoutShifts.lastAt),
        attributes: {
          "layout_shift.cumulative": Number(this.#layoutShifts.cumulative.toFixed(4)),
          "layout_shift.count": this.#layoutShifts.count,
        },
      })
    }

    return {
      name: "browser.documentLoad",
      // The page load isn't an outbound request, so "internal" is the accurate kind.
      kind: "internal",
      start_ms: this.#epochMs(navigation.fetchStart),
      end_ms: endMs,
      attributes: Object.assign(
        {
          "url.full": location.href,
          "browser.navigation.type": navigation.type,
        },
        this.#documentPhaseAttributes(navigation)
      ),
      events: events,
      spans: spans,
    }
  }

  // "It took 4 seconds to load" is only actionable if you know which part took the
  // time. These are the durations between the Navigation Timing marks already
  // recorded: getting the HTML parsed, running deferred scripts until the DOM is
  // ready, then fetching whatever else the page needs.
  #documentPhaseAttributes(navigation) {
    const attributes = {}
    const parseMs = this.#elapsedMs(navigation.responseEnd, navigation.domInteractive)
    if (parseMs !== null) {
      attributes["dom.parse_ms"] = parseMs
    }
    const deferredMs = this.#elapsedMs(navigation.domInteractive, navigation.domContentLoadedEventEnd)
    if (deferredMs !== null) {
      attributes["dom.deferred_ms"] = deferredMs
    }
    const loadMs = this.#elapsedMs(navigation.domContentLoadedEventEnd, navigation.loadEventEnd)
    if (loadMs !== null) {
      attributes["resources.load_ms"] = loadMs
    }
    return attributes
  }

  // Navigation timings are 0 until that moment has happened, so a duration can
  // only be reported when both ends are real.
  #elapsedMs(from, to) {
    if (!from || !to || to < from) {
      return null
    }
    return Math.round(to - from)
  }

  #documentFetchAttributes(navigation) {
    const attributes = {}
    // Time to First Byte. Not an OpenTelemetry semantic convention (none exists
    // for it), but the most useful single number we can report.
    const ttfbMs = navigation.responseStart - navigation.requestStart
    if (ttfbMs > 0) {
      attributes["http.response.ttfb_ms"] = Math.round(ttfbMs)
    }
    // Zero when the response came from cache, or when cross-origin timings were
    // withheld because the server sent no Timing-Allow-Origin header.
    if (navigation.transferSize > 0) {
      attributes["http.response.transfer_size"] = navigation.transferSize
    }
    if (navigation.nextHopProtocol) {
      attributes["network.protocol.name"] = navigation.nextHopProtocol
    }
    return attributes
  }

  #largestContentfulPaintAttributes(entry) {
    const attributes = {}
    if (entry.size) {
      attributes["lcp.size"] = entry.size
    }
    const element = entry.element
    if (element) {
      attributes["element.tag"] = element.tagName
      if (element.id) {
        attributes["element.id"] = element.id
      }
      // SVG's className is an object, so only report the string form.
      if (typeof element.className === "string" && element.className) {
        attributes["element.class"] = element.className
      }
    }
    // Only set for image elements, and only if the image wasn't blocked.
    if (entry.url) {
      attributes["url.full"] = entry.url
    }
    return attributes
  }

  #interactionSpan(entry) {
    const startMs = this.#epochMs(entry.startTime)
    const endMs   = this.#epochMs(entry.startTime + entry.duration)
    if (startMs === null || endMs === null) {
      return null
    }
    const attributes = {
      // "pointerdown", "keydown", "click", etc.
      "interaction.type": entry.name,
      "interaction.duration_ms": Math.round(entry.duration),
    }
    if (entry.interactionId) {
      attributes["interaction.id"] = entry.interactionId
    }
    if (entry.target?.tagName) {
      attributes["element.tag"] = entry.target.tagName
    }
    return {
      name: "browser.interaction",
      start_ms: startMs,
      end_ms: endMs,
      attributes: attributes,
    }
  }

  #epochMs(performanceTimestamp) {
    if (performanceTimestamp === undefined || performanceTimestamp === null) {
      return null
    }
    // Performance API timestamps are milliseconds since performance.timeOrigin;
    // the payload wants integer epoch milliseconds.
    return Math.round(this.#timeOriginMs + performanceTimestamp)
  }
}
