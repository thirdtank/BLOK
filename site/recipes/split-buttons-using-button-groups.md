# Split Buttons using Button Groups

Split buttons can be used to allow access to secondary functions.

## Feature

If your UI has a single primary button for the most common action, but there are several relevant
secondary actions, you can put them into a <em>split button</em> which allows access to the secondary
functions via an arrow on the primary button that shows the secondary actions instead of activating the
primary button.

## Recipe

You can mimic a split button using a button group and drop-down menu, as well as the 
`align="right"` attribute on `blok-button-group`

```html preview
<blok-button-group size="small">
  <button>Start</button>
  <details class="drop-down">
    <summary><span class="sr-only">More Actions</span></summary>
    <blok-button-group orientation="vertical" align="right">
      <button>Start Later</button>
      <button>Save Only</button>
      <button>Dry Run</button>
    </blok-button-group>
  </details>
</blok-button-group>
```
