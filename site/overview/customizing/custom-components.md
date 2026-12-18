# Creating Your Own Components

Creating your own components is largely a matter of leveraging the existing custom properties.  The best
way to do this is to use the [utility classes](/docs/reference/utilities/index.html) in your HTML to
design your component. Utility classes are extremely fast at letting you "audition" the various steps of
each scale to find the right design.

Once you are happy with your design, you have a few options:

* You can leave it as-is, with the utility classes in the HTML.  For components that aren't going to
be re-used, this is likely the simplest way to go.  You can also achieve re-use using your server-side
templating system.
* Create a custom element or CSS class for your component, and re-build it in CSS using the design tokens.  This approach is more time consuming, but can be more useful if you will re-use your component, need to provided variants, or what the component to be customized with custom properties (similar to how BLOK's work).

In either case, if your component may need behavior, you are encouraged to make it as a [custom element](/overview/customizing/custom-elements.html), and not a div with a CSS class. Just remember that custom elements have a default `display:` of `inline`.
