# Confirm Form Submission

When a form submission triggers something that can't be undone or is dangerous, it's often desirable to
confirm the submission before doing it.

## Feature

A visitor has provided information on a form and clicks the submit button.  The site shows a styled
dialog confirming the submission.  The visitor can confirm, which submits the form as usual, or dismiss
the confirmation, which doesn't submit the form.

This feature does not require JavaScript on modern browsers that support
[Invokers](https://developer.mozilla.org/en-US/docs/Web/API/Invoker_Commands_API)

## Recipe

Instead of attach behavior to the form submission or submit button, you can use `commandFor` to trigger
the dialog.  The dialog, instead of using `confirm(...)`, uses the `<dialog>` element, allowing for
styled HTML to be used.  The confirmation button in this dialog is actually the form's true submit
button.

This can be achieved by nesting the `<dialog>` inside the `<form>`, or by using the `form` property of
the `<button>` inside the dialog.  In the later case, the `<dialog>` can be located anywhere on the page.
That is the how the example below works.

See {@see:category:dialogs} for details.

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
        aria-labelledby="recipe-confirm-dialog-title">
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

## Notes

For browsers that do not implement Invokers, BLOK provides a very basic shim, however this means that
JavaScript is required for the confirmation to work.  If confirmation is critical, and you cannot rely on
JavaScript, you should not use this feature and instead redesign your UI to render a confirmation page
before actually processing the form submission.
