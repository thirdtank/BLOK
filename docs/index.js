// dist/blok.js
var Logger = class {
  /** Create a logger for the given prefix.
   *
   * @param {string|false} stringOrFalse - if false,returns a {@link BufferedLogger}. Otherwise, returns a {@link PrefixedLogger} using the param's value as the prefix.
   *
   * @returns {Logger}
   */
  static forPrefix(stringOrFalse) {
    if (!stringOrFalse) {
      return new BufferedLogger();
    } else {
      return new PrefixedLogger(stringOrFalse);
    }
  }
  /** Subclasses must implement this.
   *
   * @param {string} level - 'info' or 'warn' to indicate the logging level
   * @param {...*} args - args to pass directly to console.log
   */
  log() {
    throw `Subclass must implement`;
  }
  /** Log an informational bit of information */
  info(...args) {
    this.log("info", ...args);
  }
  /** Log a warning */
  warn(...args) {
    this.log("warn", ...args);
  }
};
var BufferedLogger = class extends Logger {
  constructor() {
    super();
    this.messages = [];
  }
  log(...args) {
    this.messages.push(args);
  }
};
var PrefixedLogger = class extends Logger {
  /** Create a PrefixedLogger.
   *
   * @param {string|true} prefixOrTrue - if true, uses the prefix `"debug"`, otherwise uses the param as the prefix to all
   * messages output.
   */
  constructor(prefixOrTrue) {
    super();
    this.prefix = prefixOrTrue === true ? "debug" : prefixOrTrue;
  }
  /** Dumps hte contents of a {@link BufferedLogger} to this logger's output.
   *
   * @param {BufferedLogger} bufferedLogger - a logger with pent-up messages, waiting to be logged.
   */
  dump(bufferedLogger) {
    if (bufferedLogger instanceof BufferedLogger) {
      bufferedLogger.messages.forEach((args) => {
        this.log(...args);
      });
    }
  }
  log(level, ...args) {
    if (typeof args[0] === "string") {
      const message = `[prefix:${this.prefix}]:${args[0]}`;
      console[level](message, ...args.slice(1));
    } else {
      console[level](this.prefix, ...args);
    }
  }
};
var Logger_default = Logger;
var RichString = class _RichString {
  /** Prefer this over the constructor, as this will
   * wrap `possiblyDefinedStringOrRichString` only if necessary
   * as well as handle `null`.
   *
   * @param {null|undefined|String|RichString} possiblyDefinedStringOrRichString - if `null`, `undefined`, or otherwise falsey, this method returns `null`. If a String, returns a new `RichString` wrapping it. If a `RichString`, returns the `RichString` unchanged.
   */
  static fromString(possiblyDefinedStringOrRichString, { allowBlank = false } = {}) {
    if (possiblyDefinedStringOrRichString instanceof _RichString) {
      return possiblyDefinedStringOrRichString;
    }
    if (allowBlank && possiblyDefinedStringOrRichString === "") {
      return new _RichString("");
    }
    if (!possiblyDefinedStringOrRichString) {
      return null;
    }
    return new _RichString(String(possiblyDefinedStringOrRichString));
  }
  /** Prefer `fromString` */
  constructor(string) {
    if (typeof string !== "string") {
      throw `You may only construct a RichString with a String, not a ${typeof string}`;
    }
    this.string = string;
  }
  /** Returns a `RichString` with the string capitalized. */
  capitalize() {
    return new _RichString(this.string.charAt(0).toUpperCase() + this.string.slice(1));
  }
  /** Returns a `RichString` with the string un-capitalized. */
  decapitalize() {
    return new _RichString(this.string.charAt(0).toLowerCase() + this.string.slice(1));
  }
  /** Returns a `RichString` with the string converted from snake or kebab case into camel case. */
  camelize() {
    return _RichString.fromString(this.string.replace(/[_.-](\w|$)/g, function(_, x) {
      return x.toUpperCase();
    }));
  }
  /** Returns a 'humanized' `RichString`, which is basically a de-camelized version with the first letter
   * capitalized.
   */
  humanize() {
    return this.decamlize({ spacer: " " }).capitalize();
  }
  /** Returns a `RichString` with the string converted from camel case to snake or kebab case.
    *
    * @param {Object} parameters
    * @param {string} parameters.spacer ["_"] - a string to use when joining words together.
    *
    */
  decamlize({ spacer = "_" } = {}) {
    if (this.string.length < 2) {
      return new _RichString(this.string.toLowerCase());
    }
    const replacement = `$1${spacer}$2`;
    const decamelized = this.string.replace(
      /([\p{Lowercase_Letter}\d])(\p{Uppercase_Letter})/gu,
      replacement
    );
    return new _RichString(
      decamelized.replace(
        /(\p{Uppercase_Letter})(\p{Uppercase_Letter}\p{Lowercase_Letter}+)/gu,
        replacement
      ).toLowerCase()
    );
  }
  /** Return the underlying String value */
  toString() {
    return this.string;
  }
  /** Return the underlying String value or null if the string is blank */
  toStringOrNull() {
    if (this.isBlank()) {
      return null;
    } else {
      return this.string;
    }
  }
  /** Returns true if this string has only whitespace in it. */
  isBlank() {
    return this.string.trim() == "";
  }
};
var RichString_default = RichString;
var BaseCustomElement = class extends HTMLElement {
  /** A {@link Logger} you can use to write warning messages.  By default, these
   * messages are not shown in the console. If you put `show-warnings` as an attribute on your
   * element, warnings sent to this logger *are* shown.
   */
  logger = Logger_default.forPrefix(null);
  #_connectedCallbackCalled = false;
  #_disconnectedCallbackCalled = false;
  constructor() {
    super();
    this.logger = Logger_default.forPrefix(null);
  }
  /** You must call this to define the custom element.  This is bascially
   * a wrapper around `customElements.define`. It is recommended that you call 
   * this inside a `DOMContentLoaded` event, or after the page's HTML has been processed.
   * 
   * @see external:CustomElementRegistry
   */
  static define() {
    if (!this.tagName) {
      throw `To use BaseCustomElement, you must define the static member tagName to return your custom tag's name`;
    }
    if (!customElements.get(this.tagName)) {
      customElements.define(this.tagName, this);
    }
  }
  showWarningsChangedCallback({ oldValue, newValue }) {
    let oldLogger;
    if (!oldValue && newValue) {
      oldLogger = this.logger;
    }
    let prefix = newValue == "" ? this.id : newValue;
    if (!prefix) {
      prefix = "UNKNOWN COMPONENT";
    }
    this.logger = Logger_default.forPrefix(prefix);
    if (oldLogger) {
      this.logger.dump(oldLogger);
    }
  }
  /**
   * Overrides the standard callback to allow subclasses to have a slightly easier API when responding
   * to attribute changes. You can override this to use the custom element callback directly. Note that if
   * you do, `show-warnings` will not have any affect and you probably don't need to bother using
   * this class as your base class.
   *
   * This method will locate a per-attribute method and call that.
   * Attribute names are assumed to be in kebab-case and are translated to camelCase to create a method name.
   * That method is `«attributeInCamelCase»ChangedCallback`, so if your attribute is `hex-code`,
   * a method named `hexCodeChangedCallback` in invoked.  If no such method is defined, a
   * warning is logged in the console, regardless of the `show-warnings` attribute.
   *
   * The method is invoked with `{oldValue,newValue,newValueAsBoolean}` - i.e. an object and not positional parameters. This 
   * means your implementation can omit any parameters it doesn't care about. `newValueAsBoolean` is not part of
   * the custom element spec, but is provided as an unambiguous way to know if a boolean attribute was set or not. This is
   * because if the value is set, it is likely to be the empty string, which is considered false by JavaScript. Cool.
   *
   * The return value of the method is ignored.
   *
   * After your method is called, if there is a method named `update`, it is called with no arguments.
   *
   * What this allows you to do is separate how you manage your element's attributes from how your logic
   * is managed. For complex elements that take a lot of attributes, this can simplify your element's code without straying too far from the spec.
   *
   * @example
   *
   * // If your element accepts the attribute `warning-message` that will be trimmed of whitespace
   * // then placed into all `H1` tags inside the element, you can manage that like so:
   * class MyElement extends BaseCustomElement {
   *   static tagName = "my-element"
   *   static observedAttributes = [
   *     "warning-message",
   *   ]
   *
   *   // called by attributeChangedCallback when warning-message's value changes
   *   warningMessageChangedCallback({newValue}) {
   *     this.warningMessage = (newValue || "").trim()
   *   }
   *
   *   // called after attributeChangedCallback calls warningMessageChangedCallback
   *   update() {
   *     this.querySelectorAll("h1").forEach( (e) => e.textContent = this.warningMessage )
   *   }
   * }
   *
   *
   * @see {@link https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_custom_elements}
   *
   */
  attributeChangedCallback(name, oldValue, newValue) {
    const callbackName = `${new RichString_default(name).camelize()}ChangedCallback`;
    if (this[callbackName]) {
      const newValueAsBoolean = newValue !== null;
      this[callbackName]({ oldValue, newValue, newValueAsBoolean });
    } else if (this.constructor.observedAttributes.indexOf(name) != -1) {
      console.warn("Observing %s but no method named %s was found to handle it", name, callbackName);
    }
    this.__update();
  }
  /** Overrides the custom element callback to set internal flags allowing you to know if your
   * element has been disconnected. When an element is disconnected, `update` is not called.
   *
   * If you want to add your own logic during disconnection, override {@link onDisconnected}.
   *
   * @see {@link https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_custom_elements}
   */
  disconnectedCallback() {
    this.#_disconnectedCallbackCalled = true;
    this.onDisconnected();
  }
  /** Override this to add logic when `disconnectedCallback` is called by the browser.  This will
   * not be called if you overrode `disconnectedCallback`.
   */
  onDisconnected() {
  }
  /** Overrides the custom element callback to set internal flags allowing you to know if your
   * element has been connected. `update` is still called for elements that have not yet connected, however
   * in practice your element will be connected before any codepath that calls `update` is called.
   *
   * To add logic when your element is connected, override {@link onConnected}
   *
   * @see {@link https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_custom_elements}
   * @see BaseCustomElement#connectedCallbackCalled
   */
  connectedCallback() {
    this.#_connectedCallbackCalled = true;
    this.onConnected();
    this.__update();
  }
  /** Override this to add logic when `connectedCallback` is called by the browser. This will
   * not be called if you overrode `connectedCallback`
   */
  onConnected() {
  }
  /** Returns true if this element is connected and the connected callback has been called.
   * This is different from `Node#isConnected`, which can return true before `connectedCallback` is called.
   */
  get connectedCallbackCalled() {
    return !!this.#_connectedCallbackCalled;
  }
  /** Override this to perform whatever logic your element must perform.
   * Because changes to your element's attributes can happen at any time and in any order,
   * you will want to consolidate all logic into one method—this one. You will also
   * want to make sure that this method is idempotent and fault-tolerant. It will be called multiple times.
   *
   * It is called by {@link BaseCustomElement#attributeChangedCallback|attributeChangedCallback} and {@link BaseCustomElement#connectedCallback|connectedCallback}, however
   * it will *not* be called after the elment has been disconnected.
   *
   * That means that any event listeners, rendering, content manipulation, or other behavior should happen hear
   * and it *must* be idempotent.  In particular, any event listeners you attach must be done with care. Using
   * anonymous functions could result in duplicate listeners.
   */
  update() {
  }
  __update() {
    if (this.#_disconnectedCallbackCalled) {
      return;
    }
    this.update();
  }
};
var BaseCustomElement_default = BaseCustomElement;
var ButtonGroup = class _ButtonGroup extends BaseCustomElement_default {
  static tagName = "blok-button-group";
  static observedAttributes = [
    "show-warnings"
  ];
  #DETAILS_DROP_DOWN_SELECTOR = "details.drop-down";
  #closeDropDown = (event) => {
    const details = this.#dropdownDetailsElement();
    if (details) {
      details.open = false;
    }
  };
  #closeOtherDropDowns = (event) => {
    if (event.target.open) {
      const parentButtonGroup = event.target.closest(_ButtonGroup.tagName);
      if (parentButtonGroup) {
        parentButtonGroup.querySelectorAll(this.#DETAILS_DROP_DOWN_SELECTOR).forEach((details) => {
          if (details != event.target) {
            details.open = false;
          }
        });
      }
    }
  };
  update() {
    const details = this.#dropdownDetailsElement();
    if (details) {
      details.addEventListener("toggle", this.#closeOtherDropDowns);
      this.querySelectorAll("button").forEach((button) => {
        button.addEventListener("click", this.#closeDropDown);
      });
      const parentButtonGroup = this.parentNode.closest(_ButtonGroup.tagName);
      if (parentButtonGroup) {
        parentButtonGroup.querySelectorAll("button").forEach((button) => {
          button.addEventListener("click", this.#closeDropDown);
        });
      }
    }
  }
  #dropdownDetailsElement() {
    return this.closest(this.#DETAILS_DROP_DOWN_SELECTOR);
  }
};
var I18nTranslation = class extends BaseCustomElement_default {
  static tagName = "blok-i18n-translation";
  static observedAttributes = [
    "show-warnings",
    "key",
    "value"
  ];
  #key = null;
  #value = "";
  keyChangedCallback({ newValue }) {
    this.#key = newValue;
  }
  valueChangedCallback({ newValue }) {
    this.#value = newValue ? String(newValue) : "";
  }
  /**
   * Called by other JavaScript to get the translated string.
   * @param {Object} interpolatedValues - Object where the keys are placeholders in the string for interpolation and the values are
   * the values to replace.  Placeholders not in the translated value are ignored. Missing placeholders won't cause an error, but the
   * placeholder will be present verbatim in the translated string.
   *
   * @example
   * const element = document.querySeletor("blok-i18n-translation[key='greeting']")
   * if (element) {
   *   const translation = element.translation({ username: "Pat" })
   *   alert(translation) // Shows 'Hello Pat'
   * }
   */
  translation(interpolatedValues) {
    if (!this.#value) {
      this.logger.warn("No value attribute for key '%s', so translation will be blank", this.#key);
    }
    return this.#value.replaceAll(/%\{([^}%]+)\}/g, (match, key) => {
      if (interpolatedValues[key]) {
        return interpolatedValues[key];
      }
      return match;
    });
  }
};
var I18nTranslation_default = I18nTranslation;
var ConstraintViolationMessage = class _ConstraintViolationMessage extends BaseCustomElement_default {
  static tagName = "blok-cv";
  static observedAttributes = [
    "show-warnings",
    "key",
    "input-name",
    "server-side",
    "client-side",
    "server-generated"
  ];
  static createElement(document2, attributes) {
    const element = document2.createElement(_ConstraintViolationMessage.tagName);
    element.setAttribute("key", this.i18nKey("cs", attributes.key));
    element.setAttribute("input-name", attributes["input-name"]);
    element.setAttribute("client-side", "");
    if (Object.hasOwn(attributes, "show-warnings")) {
      element.setAttribute("show-warnings", attributes["show-warnings"]);
    }
    return element;
  }
  static markServerSide(element) {
    if (element.tagName.toLowerCase() == this.tagName) {
      element.setAttribute("server-side", true);
    }
  }
  static clientSideSelector() {
    return `${this.tagName}:not([server-side])`;
  }
  static serverSideSelector() {
    return `${this.tagName}[server-side]`;
  }
  /** Returns the I18N key used for front-end constraint violations. This is useful
   * if you need to construct a key and want to follow Brut's conventions on how they
   * are managed.
   *
   * @param {...String} keyPath - parts of the path of the key after the namespace that Brut manages.
   */
  static i18nKey(...keyPath) {
    const path = ["cv"];
    return path.concat(keyPath).join(".");
  }
  #key = null;
  #inputNameKey = null;
  #thisFieldKey = this.#i18nKey("this_field");
  keyChangedCallback({ newValue }) {
    this.#key = newValue;
  }
  inputNameChangedCallback({ newValue }) {
    this.#inputNameKey = this.#i18nKey("cs", "fieldNames", newValue);
  }
  serverSideChangedCallback({ newValueAsBoolean }) {
  }
  clientSideChangedCallback({ newValueAsBoolean }) {
  }
  serverGeneratedChangedCallback({ newValueAsBoolean }) {
  }
  update() {
    if (!this.#key) {
      this.logger.info("No key attribute, so can't do anything");
      return;
    }
    const selector = `${I18nTranslation_default.tagName}[key='${this.#key}']`;
    const translation = document.querySelector(selector);
    if (!translation) {
      this.logger.info("Could not find translation based on selector '%s'", selector);
      return;
    }
    const fieldNameSelector = `${I18nTranslation_default.tagName}[key='${this.#inputNameKey}']`;
    const thisFieldSelector = `${I18nTranslation_default.tagName}[key='${this.#thisFieldKey}']`;
    let fieldNameTranslation = document.querySelector(fieldNameSelector);
    if (!fieldNameTranslation) {
      this.logger.info("Could not find translation for input/field name based on selector '%s'. Will try 'this field' fallback", fieldNameSelector);
      fieldNameTranslation = document.querySelector(thisFieldSelector);
      if (!fieldNameTranslation) {
        this.logger.info("Could not find translation for 'this field' fallback key, based on selector '%s'", thisFieldSelector);
      }
    }
    const fieldName = fieldNameTranslation ? fieldNameTranslation.translation() : "this field";
    this.textContent = RichString_default.fromString(translation.translation({ field: fieldName })).capitalize().toString();
  }
  /** Helper that calls the static version */
  #i18nKey(...keyPath) {
    return this.constructor.i18nKey(...keyPath);
  }
};
var ConstraintViolationMessage_default = ConstraintViolationMessage;
var ConstraintViolationMessages = class extends BaseCustomElement_default {
  static tagName = "blok-cv-messages";
  static observedAttributes = [
    "show-warnings",
    "input-name"
  ];
  onConnected() {
    if (!this.id) {
      this.id = `error-${crypto.randomUUID()}`;
    }
  }
  inputNameChangedCallback({ newValue }) {
  }
  /** 
   * Creates error messages based on the passed `ValidityState` and input name.
   *
   * This should be called as part of a Form validation event to provide a customized UX for
   * the error messages, beyond what the browser would do by default.  The keys used are the same
   * as the attributes of a `ValidityState`, so for example, a range underflow would mean that `validity.rangeUnderflow` would return
   * true.  Thus, a `<blok-cv>` would be created with `key="cv.cs.rangeUnderflow"`.
   *
   * The `cv.cs` is hard-coded to be consistent with Brut's server-side translation management.
   *
   * @param {ValidityState} validityState - the return from an element's `validity` when it's found to have constraint violations.
   * @param {String} inputName - the element's `name`.
   */
  createMessages({ validityState, inputName }) {
    const errors = this.#VALIDITY_STATE_ATTRIBUTES.filter((attribute) => validityState[attribute]);
    this.clearClientSideMessages();
    errors.forEach((key) => {
      const options = {
        key,
        "input-name": inputName
      };
      const showWarnings = this.getAttribute("show-warnings");
      if (showWarnings != null) {
        options["show-warnings"] = showWarnings;
      }
      const element = ConstraintViolationMessage_default.createElement(document, options);
      this.appendChild(element);
    });
  }
  /**
   * Clear any client-side messages previously inserted by another element.
   * This is useful to remove potentially out-of-date messages to replace with up-to-date ones.
   */
  clearClientSideMessages() {
    this.querySelectorAll(ConstraintViolationMessage_default.clientSideSelector()).forEach((element) => {
      this.removeChild(element);
    });
  }
  /**
   * Clear any server-side messages previously inserted by another element or rendered from the server.
   * This is useful to remove potentially out-of-date messages to replace with up-to-date ones.
   */
  clearServerSideMessages() {
    this.querySelectorAll(ConstraintViolationMessage_default.serverSideSelector()).forEach((element) => {
      this.removeChild(element);
    });
  }
  #VALIDITY_STATE_ATTRIBUTES = [
    "badInput",
    "patternMismatch",
    "rangeOverflow",
    "rangeUnderflow",
    "stepMismatch",
    "tooLong",
    "tooShort",
    "typeMismatch",
    "valueMissing"
    // customError omitted, since it makes no sense as a general error key to look up
  ];
};
var ConstraintViolationMessages_default = ConstraintViolationMessages;
var Form = class extends BaseCustomElement_default {
  static tagName = "blok-form";
  static observedAttributes = [
    "submitted-invalid",
    "show-warnings"
  ];
  #markFormSubmittedInvalid = (event) => {
    this.setAttribute("submitted-invalid", "");
  };
  #squelchBrowserUXAndUpdateValidity = (event) => {
    event.preventDefault();
    this.#updateValidity(event);
  };
  #updateValidity = (event) => {
    this.#updateErrorMessages(event);
  };
  #sendValid = () => {
    this.dispatchEvent(new CustomEvent("blok:valid"));
  };
  #sendInvalid = () => {
    this.dispatchEvent(new CustomEvent("blok:invalid"));
  };
  submittedInvalidChangedCallback() {
  }
  update() {
    const forms = this.querySelectorAll("form");
    if (forms.length == 0) {
      this.logger.warn("Didn't find any forms. Ignoring");
      return;
    }
    forms.forEach((form) => {
      Array.from(form.elements).forEach((formElement) => {
        formElement.addEventListener("invalid", this.#markFormSubmittedInvalid);
        formElement.addEventListener("invalid", this.#squelchBrowserUXAndUpdateValidity);
        formElement.addEventListener("input", this.#updateValidity);
      });
    });
  }
  #updateErrorMessages(event) {
    const element = event.target;
    let constraintViolationMessages = [];
    if (element.name && element.form) {
      const selector = `${ConstraintViolationMessages_default.tagName}[input-name='${element.name}']`;
      constraintViolationMessages = element.form.querySelectorAll(selector);
      if (constraintViolationMessages.length == 0) {
        const label = element.closest("label");
        if (label) {
          constraintViolationMessages = label.querySelectorAll(`${ConstraintViolationMessages_default.tagName}:not([input-name])`);
        }
      }
      if (constraintViolationMessages.length == 0) {
        this.logger.warn(`Did not find any elements matching ${selector}, so no error messages will be shown`);
      }
    } else {
      if (element.name) {
        this.logger.warn("Element has a name (%s), but is not associated with any form.", element.name);
      } else {
        this.logger.warn("Element has a form, but has no name, which means we cannot locate %s by input-name", ConstraintViolationMessages_default.tagName);
      }
    }
    if (constraintViolationMessages.length == 0) {
      return;
    }
    let anyErrors = false;
    constraintViolationMessages.forEach((errorLabel2) => {
      if (element.validity.valid) {
        errorLabel2.clearClientSideMessages();
      } else {
        anyErrors = true;
        errorLabel2.createMessages({
          validityState: element.validity,
          inputName: element.name
        });
      }
    });
    if (this.hasAttribute("submitted-invalid")) {
      if (anyErrors) {
        element.setAttribute("aria-invalid", "true");
        element.setAttribute("aria-errormessage", errorLabel.id);
      } else {
        element.removeAttribute("aria-invalid");
        element.removeAttribute("aria-errormessage");
      }
    }
    if (anyErrors) {
      this.#sendInvalid();
    } else {
      this.#sendValid();
    }
  }
};
var Form_default = Form;
var I18nMessage = class extends BaseCustomElement_default {
  static tagName = "blok-i18n-message";
  static observedAttributes = [
    "show-warnings",
    "key"
  ];
  #key = null;
  keyChangedCallback({ newValue }) {
    this.#key = newValue;
  }
  update() {
    if (!this.#key) {
      this.logger.info("No key attribute, so can't do anything");
      return;
    }
    const selector = `${I18nTranslation_default.tagName}[key='${this.#key}']`;
    const translation = document.querySelector(selector);
    if (!translation) {
      this.logger.info("Could not find translation based on selector '%s'", selector);
      return;
    }
    this.textContent = RichString_default.fromString(translation.translation(), { allowBlank: true }).capitalize().toString();
  }
};
var I18nMessage_default = I18nMessage;
var Instrumentation = class extends BaseCustomElement_default {
  static tagName = "blok-instrumentation";
  static observedAttributes = [
    "show-warnings",
    "url"
  ];
  // Version of the payload contract Brut's InstrumentationHandler understands.
  // Not semver: only the major version is part of the string, and the server
  // ignores payloads whose version it doesn't recognize.
  static schemaVersion = "blok-instrumentation/v1";
  // Interactions shorter than this are ignored. 40ms is the smallest value the
  // Event Timing API will report for all event types, and keeps the payload from
  // being filled with trivial handlers.
  static interactionDurationThresholdMs = 40;
  // Caps how many interaction spans are sent, to keep the payload small and under
  // the server's size limit.
  static maxInteractions = 20;
  #url = null;
  #started = false;
  #sent = false;
  #observers = [];
  // Epoch milliseconds when the performance timeline started. Every Performance
  // API timestamp is relative to this, so it's needed to produce epoch ms.
  #timeOriginMs = Math.round(performance.timeOrigin || Date.now() - performance.now());
  #navigation = null;
  #paints = [];
  #largestContentfulPaint = null;
  #layoutShifts = { count: 0, cumulative: 0, lastAt: null };
  #interactions = [];
  #traceparent = null;
  urlChangedCallback({ newValue }) {
    this.#url = newValue;
  }
  update() {
    if (this.#started) {
      return;
    }
    if (!this.#url) {
      this.logger.warn("No 'url' attribute - not collecting instrumentation");
      return;
    }
    this.#traceparent = document.querySelector('meta[name="traceparent"]')?.content;
    if (!this.#traceparent) {
      this.logger.warn(
        "No <meta name='traceparent'> element and/or it contained not contents - instrumentation cannot be sent"
      );
      return;
    }
    this.#started = true;
    if (typeof PerformanceObserver === "undefined") {
      this.logger.warn("PerformanceObserver is not available in this browser - no instrumentation will be sent");
      return;
    }
    this.#observeMetrics();
    addEventListener("pagehide", this.#send);
    document.addEventListener("visibilitychange", this.#sendIfHidden);
  }
  #observeMetrics() {
    this.#navigation = this.#readNavigationTiming();
    this.#observe("paint", (entries) => {
      this.#paints = entries;
    });
    this.#observe("largest-contentful-paint", (entries) => {
      this.#largestContentfulPaint = entries[entries.length - 1];
    });
    this.#observe("layout-shift", (entries) => {
      entries.forEach((entry) => {
        if (entry.hadRecentInput) {
          return;
        }
        this.#layoutShifts.count += 1;
        this.#layoutShifts.cumulative += entry.value;
        this.#layoutShifts.lastAt = entry.startTime;
      });
    });
    this.#observe(
      "event",
      (entries) => {
        entries.forEach((entry) => {
          if (this.#interactions.length >= this.constructor.maxInteractions) {
            return;
          }
          this.#interactions.push(entry);
        });
      },
      { durationThreshold: this.constructor.interactionDurationThresholdMs }
    );
  }
  #observe(type, callback, options = {}) {
    if (!(PerformanceObserver.supportedEntryTypes || []).includes(type)) {
      this.logger.info("This browser does not report '%s' performance entries - that metric will be omitted", type);
      return;
    }
    const observer = new PerformanceObserver((list) => {
      callback(list.getEntries());
    });
    observer.observe({ type, buffered: true, ...options });
    this.#observers.push(observer);
  }
  #readNavigationTiming() {
    if (!performance.getEntriesByType) {
      return null;
    }
    const entries = performance.getEntriesByType("navigation");
    if (entries.length > 0) {
      return entries[0];
    }
    this.logger.warn("This browser does not report a 'navigation' performance entry - document timings will be omitted");
    return null;
  }
  #sendIfHidden = () => {
    if (document.visibilityState === "hidden") {
      this.#send();
    }
  };
  #send = () => {
    if (this.#sent) {
      return;
    }
    this.#sent = true;
    fetch(this.#url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "traceparent": this.#traceparent
      },
      body: JSON.stringify(this.#payload()),
      // Lets the request finish after the page is gone.
      keepalive: true
    }).then((response) => {
      if (!response.ok) {
        console.warn("Instrumentation was not accepted: %d %s", response.status, response.statusText);
      }
    }).catch((error) => {
      console.warn("Could not send instrumentation: %o", error);
    });
  };
  #payload() {
    const spans = [];
    const documentLoad = this.#documentLoadSpan();
    if (documentLoad) {
      spans.push(documentLoad);
    }
    this.#interactions.forEach((entry) => {
      const span = this.#interactionSpan(entry);
      if (span) {
        spans.push(span);
      }
    });
    return {
      schemaVersion: this.constructor.schemaVersion,
      // Brut creates a new OpenTelemetry resource per payload, so this describes
      // the browser, not the app.
      resource: this.#resource(),
      spans
    };
  }
  #resource() {
    const resource = {
      // Each browser is its own resource with its own name. Brut only invents one
      // ("«app id»-browser") for clients that send no resource at all.
      "service.name": this.#serviceName(),
      "telemetry.sdk.name": "blok-instrumentation",
      "telemetry.sdk.language": "webjs",
      "user_agent.original": navigator.userAgent,
      "browser.language": navigator.language
    };
    return resource;
  }
  #serviceName() {
    let id;
    try {
      const key = "blok-instrumentation-browser-id";
      id = localStorage.getItem(key);
      if (!id) {
        id = this.#randomId();
        localStorage.setItem(key, id);
      }
    } catch (_) {
      id = this.#randomId();
    }
    return `browser-${id}`;
  }
  #randomId() {
    return globalThis.crypto?.randomUUID?.() ?? Math.random().toString(16).slice(2);
  }
  #documentLoadSpan() {
    if (!this.#navigation) {
      return null;
    }
    const navigation = this.#navigation;
    const events = [];
    const spans = [];
    const endMs = navigation.loadEventEnd > 0 ? this.#epochMs(navigation.loadEventEnd) : Date.now();
    if (navigation.responseEnd > 0) {
      spans.push({
        name: "browser.documentFetch",
        kind: "client",
        start_ms: this.#epochMs(navigation.fetchStart),
        end_ms: this.#epochMs(navigation.responseEnd),
        attributes: this.#documentFetchAttributes(navigation)
      });
    }
    if (navigation.domContentLoadedEventEnd > 0) {
      events.push({
        name: "domContentLoaded",
        at_ms: this.#epochMs(navigation.domContentLoadedEventEnd)
      });
    }
    this.#paints.forEach((paint) => {
      events.push({
        name: paint.name,
        at_ms: this.#epochMs(paint.startTime)
      });
    });
    if (this.#largestContentfulPaint) {
      events.push({
        name: "largest-contentful-paint",
        at_ms: this.#epochMs(this.#largestContentfulPaint.startTime),
        attributes: this.#largestContentfulPaintAttributes(this.#largestContentfulPaint)
      });
    }
    if (this.#layoutShifts.count > 0) {
      events.push({
        name: "cumulative-layout-shift",
        at_ms: this.#epochMs(this.#layoutShifts.lastAt),
        attributes: {
          "layout_shift.cumulative": Number(this.#layoutShifts.cumulative.toFixed(4)),
          "layout_shift.count": this.#layoutShifts.count
        }
      });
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
          "browser.navigation.type": navigation.type
        },
        this.#documentPhaseAttributes(navigation)
      ),
      events,
      spans
    };
  }
  // "It took 4 seconds to load" is only actionable if you know which part took the
  // time. These are the durations between the Navigation Timing marks already
  // recorded: getting the HTML parsed, running deferred scripts until the DOM is
  // ready, then fetching whatever else the page needs.
  #documentPhaseAttributes(navigation) {
    const attributes = {};
    const parseMs = this.#elapsedMs(navigation.responseEnd, navigation.domInteractive);
    if (parseMs !== null) {
      attributes["dom.parse_ms"] = parseMs;
    }
    const deferredMs = this.#elapsedMs(navigation.domInteractive, navigation.domContentLoadedEventEnd);
    if (deferredMs !== null) {
      attributes["dom.deferred_ms"] = deferredMs;
    }
    const loadMs = this.#elapsedMs(navigation.domContentLoadedEventEnd, navigation.loadEventEnd);
    if (loadMs !== null) {
      attributes["resources.load_ms"] = loadMs;
    }
    return attributes;
  }
  // Navigation timings are 0 until that moment has happened, so a duration can
  // only be reported when both ends are real.
  #elapsedMs(from, to) {
    if (!from || !to || to < from) {
      return null;
    }
    return Math.round(to - from);
  }
  #documentFetchAttributes(navigation) {
    const attributes = {};
    const ttfbMs = navigation.responseStart - navigation.requestStart;
    if (ttfbMs > 0) {
      attributes["http.response.ttfb_ms"] = Math.round(ttfbMs);
    }
    if (navigation.transferSize > 0) {
      attributes["http.response.transfer_size"] = navigation.transferSize;
    }
    if (navigation.nextHopProtocol) {
      attributes["network.protocol.name"] = navigation.nextHopProtocol;
    }
    return attributes;
  }
  #largestContentfulPaintAttributes(entry) {
    const attributes = {};
    if (entry.size) {
      attributes["lcp.size"] = entry.size;
    }
    const element = entry.element;
    if (element) {
      attributes["element.tag"] = element.tagName;
      if (element.id) {
        attributes["element.id"] = element.id;
      }
      if (typeof element.className === "string" && element.className) {
        attributes["element.class"] = element.className;
      }
    }
    if (entry.url) {
      attributes["url.full"] = entry.url;
    }
    return attributes;
  }
  #interactionSpan(entry) {
    const startMs = this.#epochMs(entry.startTime);
    const endMs = this.#epochMs(entry.startTime + entry.duration);
    if (startMs === null || endMs === null) {
      return null;
    }
    const attributes = {
      // "pointerdown", "keydown", "click", etc.
      "interaction.type": entry.name,
      "interaction.duration_ms": Math.round(entry.duration)
    };
    if (entry.interactionId) {
      attributes["interaction.id"] = entry.interactionId;
    }
    if (entry.target?.tagName) {
      attributes["element.tag"] = entry.target.tagName;
    }
    return {
      name: "browser.interaction",
      start_ms: startMs,
      end_ms: endMs,
      attributes
    };
  }
  #epochMs(performanceTimestamp) {
    if (performanceTimestamp === void 0 || performanceTimestamp === null) {
      return null;
    }
    return Math.round(this.#timeOriginMs + performanceTimestamp);
  }
};
var Notification = class extends BaseCustomElement_default {
  static tagName = "blok-notification";
  static observedAttributes = [
    "show-warnings"
  ];
  #dismissListener = (event) => {
    this.setAttribute("dismissed", "");
  };
  update() {
    this.querySelectorAll("button[type='button']").forEach((button) => {
      button.addEventListener("click", this.#dismissListener);
    });
  }
};
var RangeValue = class extends BaseCustomElement_default {
  static tagName = "blok-range-value";
  static observedAttributes = [
    "show-warnings"
  ];
  #updateValue = (event) => {
    this.textContent = event.target.value;
  };
  #updateValueFromMutation = (mutations) => {
    if (mutations.length > 0) {
      const latestMutation = mutations[mutations.length - 1];
      if (latestMutation.target.value && latestMutation.target.hasAttribute("value")) {
        this.textContent = latestMutation.target.value;
      } else {
        this.textContent = "";
      }
    }
  };
  update() {
    const element = this.#element();
    if (element) {
      this.textContent = element.value;
      if (element.tagName === "INPUT") {
        element.addEventListener("input", this.#updateValue);
      } else {
        const observer = new MutationObserver(this.#updateValueFromMutation);
        observer.observe(element, {
          attributes: true,
          attributeFilter: ["value"]
        });
      }
    }
  }
  #element() {
    const label = this.closest("label");
    if (label) {
      const elements = label.querySelectorAll("input[type='range'],progress,meter");
      if (elements.length == 1) {
        return elements[0];
      } else if (elements.length == 0) {
        this.logger.warn("No <input type='range'>,<progress>, or <meter> inside the <label> containing this element - nothing to do");
      } else {
        this.logger.warn("Found %d <input type='range'>,<progress>, and/or <meter> elements inside the <label> containing this element - don't know which range to use", elements.length);
      }
    } else {
      this.logger.warn("No <label> containing this element - cannot locate range/meter/progress");
    }
    return null;
  }
};
var Tabs = class extends BaseCustomElement_default {
  static tagName = "blok-tabs";
  static observedAttributes = [
    "tab-selection-pushes-and-restores-state",
    "show-warnings"
  ];
  tabSelectionPushesAndRestoresStateChangedCallback({ newValue, oldValue }) {
    this.#pushAndRestoreTabState = newValue != null;
  }
  update() {
    this.#tabs().forEach((tab) => {
      tab.addEventListener("click", this.#tabClicked);
    });
  }
  #pushAndRestoreTabState = false;
  #tabClicked = (event) => {
    event.preventDefault();
    this.#setTabAsSelected(event.target);
    event.preventDefault();
  };
  #reloadTab = (event) => {
    const tab = document.getElementById(event.state.tabId);
    if (tab) {
      this.#setTabAsSelected(tab, { skipPushState: true });
    }
  };
  #setTabAsSelected(selectedTab, { skipPushState = false } = {}) {
    this.#tabs().forEach((tab) => {
      const tabPanels = [];
      const ariaControls = tab.getAttribute("aria-controls");
      if (ariaControls) {
        ariaControls.split(/\s+/).forEach((id) => {
          const panel = document.getElementById(id);
          if (panel) {
            tabPanels.push(panel);
          } else {
            this.logger.warn("Tab %o references panel with id %s, but no such element exists with that id", tab, id);
          }
        });
      }
      if (tab == selectedTab) {
        tab.setAttribute("aria-selected", true);
        tab.setAttribute("tabindex", "0");
        tabPanels.forEach((panel) => panel.removeAttribute("hidden"));
        if (this.#pushAndRestoreTabState && !skipPushState) {
          let href = tab.getAttribute("href") || "";
          if (href.startsWith("?")) {
            let hrefQueryString = href.slice(1);
            const anchorIndex = hrefQueryString.indexOf("#");
            if (anchorIndex != -1) {
              hrefQueryString = hrefQueryString.slice(-1 * (hrefQueryString.length - anchorIndex - 1));
            }
            const currentQuery = new URLSearchParams(window.location.search);
            const hrefQuery = new URLSearchParams(hrefQueryString);
            hrefQuery.forEach((value, key) => {
              currentQuery.set(key, value);
            });
            href = "?" + currentQuery.toString() + (anchorIndex == -1 ? "" : hrefQueryString.slice(anchorIndex));
          }
          window.history.pushState({ tabId: tab.id }, "", href);
          window.addEventListener("popstate", this.#reloadTab);
        }
        this.dispatchEvent(new CustomEvent("blok:tabselected", { tabId: tab.id }));
      } else {
        tab.setAttribute("aria-selected", false);
        tab.setAttribute("tabindex", "-1");
        tabPanels.forEach((panel) => panel.setAttribute("hidden", true));
      }
    });
  }
  #tabs() {
    const tabs = [];
    this.querySelectorAll("[role=tab]").forEach((tab) => {
      if (tab.tagName.toLowerCase() == "a" || tab.tagName.toLowerCase() == "button") {
        tabs.push(tab);
      } else {
        this.logger.warn("An element with tag %s was assigned role=tab, and %s doesn't work that way. Use an <a> or a <button>", tab.tagName, this.constructor.name);
      }
    });
    return tabs;
  }
};
var Tabs_default = Tabs;
var BLOKCustomElements = class {
  /** Defines all BLOK custom elements. */
  static defineAll() {
    ButtonGroup.define();
    ConstraintViolationMessage_default.define();
    ConstraintViolationMessages_default.define();
    Form_default.define();
    I18nTranslation_default.define();
    I18nMessage_default.define();
    Instrumentation.define();
    Notification.define();
    RangeValue.define();
    Tabs_default.define();
  }
};
var hasNativeInvoker = "commandForElement" in HTMLButtonElement.prototype;
var COMMANDS = {
  "show-modal": (dialog) => {
    if (!dialog.open) dialog.showModal?.();
  },
  "close": (dialog) => {
    if (dialog.open) dialog.close?.();
  },
  "request-close": (dialog) => {
    const cancelled = !dialog.dispatchEvent(
      new Event("cancel", { bubbles: false, cancelable: true })
    );
    if (!cancelled) dialog.close?.();
  }
};
function polyfillInvokerCommands() {
  const logger = Logger_default.forPrefix("invoker-shim");
  if (hasNativeInvoker) {
    return;
  }
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented) {
      return;
    }
    const invoker = event.target.closest?.("[commandfor][command]");
    if (!invoker) {
      return;
    }
    const command = invoker.getAttribute("command");
    const target = document.getElementById(invoker.getAttribute("commandfor"));
    if (!target) {
      logger.warn(`commandFor='${target}' - no element with id ${target}`);
      return;
    }
    const run = COMMANDS[command];
    if (!run) {
      logger.warn(`command='${command}' is not supported`);
      return;
    }
    event.preventDefault();
    run(target);
  });
}
polyfillInvokerCommands();

// site/index.js
BLOKCustomElements.defineAll();
