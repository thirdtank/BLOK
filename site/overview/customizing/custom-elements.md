# Creating Your Own Custom Elements

If you aren't using a front-end framework like React (kudos to you!), you can achieve progressive
enhancement or basic client-side dynamic behavior by using web standards: custom elements.

You can create your custom elements directly against the browser's API, but you may find it convienient
to subclass [`BaseCustomElement`](/js/BaseCustomElement.html), as it provides some ergonomic features.

Here is how BLOK's `blok-i18n-message` would look using the browser's API directly:

```javascript
class I18nMessage extends HTMLElement {
  static observedAttributes = [ "key" ]

  _key = null

  attributeChangedCallback(name,oldValue,newValue) {
    if (name == "key") {
      this._key = newValue
      this.update()
    }
  }

  connectedCallback() { this.update() }

  update() {
    if (!this._key) { return }

    const selector = `blok-i18-translation[key='${this._key}']`
    const translation = document.querySelector(selector)
    if (!translation) { return }

    this.textContent = this._textContent({translation})
  }

  _textContent({translation}) {
    return RichString.fromString(
      translation.translation(),
      {allowBlank: true }
    ).capitalize().toString()
  }
}
// Elsewhere...
customElementRegistry.define("blok-i18-message", I18nMessage);
```

This ensures the contents are updated whenever `key` changes.  A bit of code can be saved by using
`BaseCustomElement`:

```javascript
class I18nMessage extends BaseCustomElement {
  static tagName = "blok-i18n-message" // usable for others' selectors
  static observedAttributes = [ "key" ]

  _key = null

  // Called by attributeChangedCallback
  keyChangedCallback({newValue}) {
    this._key = newValue
  }

  // called by attributeChangedCallback and connectedCallback
  update() {
    // Generally the same
  }
}
// elsewhere
I18nMessage.define()
```

`BaseCustomElement` also has a developer logging facility to help debug mistakes made when using a custom
element.

The benefit to putting your dynamic behavior inside custom elements is that their dependencies generally won't change, since they are part of the browser's API.  If you need to eject from BLOK, it's trivial to convert your `BaseCustomElement`-powered classes to standard (or you can inline BLOK's `BaseCustomElement` to your project).
