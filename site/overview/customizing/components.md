# Customizing Components

BLOK's components are typically built from the design system custom properties as well as custom
properties specific to those components.  The component's CSS often derives other values from these base
properties, which allows you to tweak the components while maintaining BLOK's general style.

For example, BLOK provides a tag like so:

```html preview
<p>
  Brutalism
  <blok-tag>Architecture</blok-tag>
</p>
```

You can make a "danger" tag in bold red with less rounded corners like so:

```html preview
<style>
blok-tag[status=danger] {
  --tag-br: 0;
  --tag-color: light-dark(
    var(--red-50),
    var(--red-800)
  );
  --tag-bg-color: light-dark(
    var(--red-600),
    var(--red-100)
  );
}
</style>
<p>
  Brutalism
  <blok-tag status="danger">Architecture</blok-tag>
</p>
```

The border is derived from the `--tag-color`, so your customized tag retains this behavior.

Component custom properties are documented on each component's documentation page. You can globally
redefine them to change all components if you like, for example to make BLOK's tags not have "notched"
corners, you could do this in your app's CSS:

```css
blok-tag {
  --tag-br: var(--br-2);
  border-radius: var(--tag-br);
}
```

You can certainly use the [utility classes](/docs/reference/utilities/index.html) in your HTML to achieve
similar behavior but note that utility classes do not account for dark mode: `orange-300` is always the
300-level orange no matter what mode the user has set.
