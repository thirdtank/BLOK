# Recipes

Recipes are task-oriented examples. Each one starts from a problem you're likely to have — confirming
a destructive action, collecting extra data without leaving the page, building a multi-step flow — and
shows how to solve it with BLOK, using markup you can copy into your app.

Recipes are not reference documentation. For the mechanics of a component — the markup it expects, the
states it supports, and the custom properties you can override — see the [Reference](/docs/reference/index.html)
and [Custom Properties](/docs/properties/index.html) sections.

## Adding a Recipe

Recipes are authored Markdown pages under `site/recipes/`. Each file becomes one page:

* The filename is the slug used for links and for `@see:recipe:<slug>` cross-references.
* The first H1 is the page title and the text used in the navigation.
* H2 headings become the page's "On this Page" table of contents.
* A fenced code block whose info string includes `preview` (for example `html preview`) renders a live
  preview with a dark/light toggle, so recipes show working markup instead of static code.
