# Confirm Form Submission

Ask the visitor to confirm a submission that can't be undone, without `confirm(...)` and without any
JavaScript.

## The Approach

The web already has one mechanism for user actions: submitting a form. Instead of interrupting that
submission with `confirm(...)`, put a `<dialog>` in front of it.

Move the form's submit button into the dialog, and make the button that used to submit the form open
the dialog instead:

* The button that was the submit button becomes `type="button"` with `commandfor` pointing at the
  dialog and `command="show-modal"`, so it opens the dialog instead of submitting.
* The real submit button lives inside the dialog and uses `form="<form-id>"`, so it still submits the
  form even though it's outside it.
* An optional `<button type="button" command="request-close">` acts as "Nevermind". Put both buttons in
  a `<div>` so the dialog lays them out as a row.

## Example

```html preview
<blok-form>
  <form method="GET" id="recipe-confirm-form">
    <input type="hidden" name="hidden-value" value="form was submitted">
    <label>
      Sample Value
      <input type="text" name="sample">
    </label>
    <div>
      <button type="button"
              commandfor="recipe-confirm-dialog"
              command="show-modal"
              class="primary">
        Submit
      </button>
    </div>
  </form>
</blok-form>
<dialog id="recipe-confirm-dialog"
        aria-labeledby="recipe-confirm-dialog-title">
  <h2 id="recipe-confirm-dialog-title">Submit this?</h2>
  <p>
    Once you submit your sample, it can't be undone.
  </p>
  <div>
    <button class="small"
            commandfor="recipe-confirm-dialog"
            command="request-close">
      Nevermind
    </button>
    <button form="recipe-confirm-form" class="primary">
      Submit Sample
    </button>
  </div>
</dialog>
```

## When to Use This

This technique applies to any user action that ultimately submits a form, which is how the web is
designed. Because of that it covers most confirmation needs and shouldn't require `confirm(...)`.

See {@see:category:dialogs} for the dialog markup BLOK expects, and {@see:property-group:dialogs} for
the dialog values you can override.
