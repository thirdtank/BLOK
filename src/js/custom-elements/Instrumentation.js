import BaseCustomElement from "./BaseCustomElement"

/**
 * Captures and sends browser metrics to an endpoint. This does not use the
 * standard OLTP schema due to its complexity. This element is designed to work with
 * a server component in Brut, which records this information into 
 * a server span.
 *
 * This sends only one payload when the page itself is hidden or unloaded.  It attempts
 * to capture relevant core web vitals:
 *
 * * `browser.documentLoad`
 * * `browser.documentFetch` span for the document request itself
 * * Time to First Byte via `navigation.responseStart - navigation.requestStart`
 * * Paint Timing: `first-paint` and `first-contentful-paint`, as events
 * * Largest Contentful Paint, as an event with attributes describing the
 *   element that was painted
 * * Cumulative Layout Shift, as a single event with the running total
 * * Event Timing, as `browser.interaction` spans
 *
 * Notes:
 *
 * * Times are milliseconds from the epoch, not relative to `performance.timeOrigin`.
 * * This requires a `<meta name="traceparent">` in the header so it can be connected
 *   to a larger OTel setup
 * * This will send a unique resource name, as browsers are unique resource's from 
 *   OTel's perspective.
 * * Due to complexity, setting `show-warnings` is recommended until you are ready to deploy
 *   as you will see significant logs about how this element behaves.
 *
 * **NOTE:** This component was primarily written by an AI, but reviewed and cleaned up by a person. This
 * documentation was written by a person.
 *
 * @attr {string} url - where to send the payload, required.
 *
 * @customElement blok-instrumentation
 * @example
 * <head>
 *   <meta name="traceparent" content="00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01">
 * </head>
 * <body>
 *   <blok-instrumentation
 *     show-warnings
 *     url="/__brut/instrumentation">
 *   </blok-instrumentation>
 * </body>
 */
export default class Instrumentation extends BaseCustomElement {
  static tagName = "blok-instrumentation"
  static observedAttributes = [
    "show-warnings",
    "url",
  ]

  static schemaVersion = "blok-instrumentation/v1"
  static interactionDurationThresholdMs = 40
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
    if (this.#started) {
      return
    }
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

    addEventListener("pagehide", this.#send)
    // If the page is killed w/out a pagehide event ever being sent
    document.addEventListener("visibilitychange", this.#sendIfHidden)
  }

  #observeMetrics() {
    this.#navigation = this.#readNavigationTiming()

    this.#observe("paint", (entries) => {
      this.#paints = entries
    })

    this.#observe("largest-contentful-paint", (entries) => {
      this.#largestContentfulPaint = entries[entries.length - 1]
    })

    this.#observe("layout-shift", (entries) => {
      entries.forEach( (entry) => {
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
    if (!(PerformanceObserver.supportedEntryTypes || []).includes(type)) {
      this.logger.info("This browser does not report '%s' performance entries - that metric will be omitted", type)
      return
    }
    const observer = new PerformanceObserver( (list) => { callback(list.getEntries()) })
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
      resource: this.#resource(),
      spans: spans,
    }
  }

  #resource() {
    const resource = {
      "service.name": this.#serviceName(),
      "telemetry.sdk.name": "blok-instrumentation",
      "telemetry.sdk.language": "webjs",
      "user_agent.original": navigator.userAgent,
      "browser.language": navigator.language,
    }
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
      id = this.#randomId()
    }
    return `browser-${id}`
  }

  #randomId() {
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

  #elapsedMs(from, to) {
    if (!from || !to || to < from) {
      return null
    }
    return Math.round(to - from)
  }

  #documentFetchAttributes(navigation) {
    const attributes = {}
    const ttfbMs = navigation.responseStart - navigation.requestStart
    if (ttfbMs > 0) {
      attributes["http.response.ttfb_ms"] = Math.round(ttfbMs)
    }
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
      if (typeof element.className === "string" && element.className) {
        attributes["element.class"] = element.className
      }
    }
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
    return Math.round(this.#timeOriginMs + performanceTimestamp)
  }
}
