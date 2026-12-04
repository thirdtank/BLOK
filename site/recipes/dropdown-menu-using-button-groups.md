# Drop-Down Menus using Button Groups

You can use {@see:category:button-groups} with `<details class="drop-down">` to create drop-down menu
bars.

## Feature

You have a complex set of actions to store in a small space, and these actions are not all the same
priority or importance.  You can create a Button Group where some buttons are actually drop-down menus
allowing access to more actions.

## Recipe

To create a complex button group with a drop-down menu inside, you can put a `<details class="drop-down">` inside the `<blok-button-group>`.  Note that clicking any button in the button group will close any and all of the `<details class="drop-down">` elements, to attempt to mimic a real menubar.

```html preview
<blok-button-group>
  <button>Start</button>
  <details class="drop-down">
    <summary>Edit</summary>
    <blok-button-group orientation="vertical">
      <button>Cut</button>
      <button>Copy</button>
      <button>Paste</button>
      <button>Paste Special…</button>
    </blok-button-group>
  </details>
  <button>Exit</button>
</blok-button-group>
<p>
  Structural truth at all costs was their motto and
  all buildings which attempted to conceal the true nature
  of their construction, or to disguise the 
  materials in which they were carried out,
  stood convicted of acting a lie. 
</p>
```

You can mix and match other classes of buttons for the most part and things work as expected.

```html preview
<blok-button-group>
  <details class="drop-down">
    <summary>Edit</summary>
    <blok-button-group show-warnings orientation="vertical">
      <button class="danger">Cut</button>
      <button>Copy</button>
      <button>Paste</button>
      <button>Paste Special…</button>
    </blok-button-group>
  </details>
  <button>Start</button>
  <button>Exit</button>
  <details class="drop-down">
    <summary>View</summary>
    <blok-button-group size="large">
      <button>Decrease</button>
      <button>Increast</button>
      <button>Max</button>
      <button>100%</button>
    </blok-button-group>
  </details>
</blok-button-group>
<p>
  Structural truth at all costs was their motto and
  all buildings which attempted to conceal the true nature
  of their construction, or to disguise the 
  materials in which they were carried out,
  stood convicted of acting a lie. 
</p>
```

