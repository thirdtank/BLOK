# Auto-generating Docs

Goal is to parse comments from the .css files to use as input to an automatically-generated documentation
site.

## Phase 1 - Static Docs

In phase 1, we want to set up the infrastructure needed to produce an entire website for this library, but without any of the dynamic documentation or references.

We'll use EJS to produce HTML files.

* EJS files will live in `tools/ejs`
* Static content authored by me will life in `site`
* Output will live `docs`
* Static content will be Markdown by default. The path to the file will be the path to 
  the generated HTML. For example, `site/about.md` will generate `docs/about.html`.
* All HTML files will reference `blok.css`, eg `docs/blok.css` should be udpated with the
latest source

To drive all this, `bin/docs` will call a new CLI app in `tools/js/docs.js`.  `tools/js/docs.js` should
follow existing JS conventions.  `bin/build` must succeed before `docs.js` is called.  `docs.js` will
then examine `site` and convert any markdown files to html as described above. Any other files found
should just be copied to `docs`

## Phase 2 - Outline of the actual site

Before we start auto-generating, we want to sketch out the basic design of the site:

* `/index.html` - the landing page that hypes up BLOK.  It should have an obvious "get started" link to
`/docs/index.html`
* `/docs/` - the root of the documentation, which will be a mix of hand-crafted and auto-generated
* `/docs/index.html` - the "getting started" page that shows how to install and use at a high level.
* `/docs/reference/index.html` - root of what will be generated documentation. Minimal Boilerplate  for
now
* `/recipes/index.html` - root for task-oriented recipes (see Phase 5)

### Design of `/docs/`

The `/docs/` section should use the now-standard three-column approach:

* Left column is a scrollable two-level nav showing headings and subheadings. headings aren't links, subheadings are.
* Right column is a floating nav showing a single-level table of contents for the current page.
* Middle column is the content.

### Deliverables

* `site/index.md` - basic update to act as a marketing page as described above
* `site/docs/index.md` - basic content for "getting started", but using a different EJS template so
that we see the navs.
* `site/docs/nav.json` - a standin for a future dynamic nav - this can just have three sections of 4
links each, boilerplate must to vet the design
* `site/docs.css` - CSS for the doc site

### Constraints

* Don't use BLOK utility classes - instead write CSS and use BLOK custom properties or normal CSS.
* Avoid `class=` on elements unless there's no other way to style. Use semantic elements and/or aria
roles and target those
* No client-side JavaScript!

## Phase 3 - Generate docs for properties

In this phase, we want to generate documentation for the properties specified in src/css/base/properties.  This documentation will
take up a section of the nav called "Custom Properties" that will come between Getting Started and Reference.

The pages for this new section map to the files/directories in src/css/base/properties (logic below), plus any `.css` file that
declares `@property-group:<name>` (described below) elsewhere in `src/css` (currently only `src/css/components`).  Each such file or
directory represents a page, and files that share the same `@property-group` name become subsections of one page.

### Section/Page parsing logic

Inside src/css/base/properties are either .css files or directories.  Each file or directory represents a page to be generated.
index.css should be ignored.

For directories, each file inside there represents a subnsection of the generated page, again excluding index.css.  There is only
one level of depth.

Given what's there now, we'd expect four pages: palette, semantic, spacing, typography.  palette would have two subsections, spacing 4, and typography 5.

### Page Contents / Extracting Documentation

Each .css file should contain at least one block containing custom-property declarations.  The comment that precedes the first
block is the documentation at the top of each page (interpreted as markdown).  Custom-property declarations are collected in
order from **all** blocks (`:root`, `:where(.BLOK)`, etc.) and treated identically, so a file may split its properties across `:root` and
`:where(.BLOK)` without changing the generated docs.

Inside each block, custom properties are each preceded by a comment.  These comments should be treated as markdown, but keep in
mind there are @-rules discussed below.

The format of each entry should be the custom property name, it's documentation, and then the CSS/code showing its definition.

For example:

```css
/** default leading for all text. */
--default-leading: 1.4;
```

Might produce something like this:

    ###  `--default-leading`

    default leading for all text

    ```css
    --default-leading: 1.4;
    ```

Keep the markup and design minimal so I can tweak it all later.


### @-rules

`@-rules` are formatted like so:

```
@key:value
```

* Starts with the literal `@`
* Followed by a key that must be all lowercase letters, numbers, or dashes.
* Followed by a literal colon (no spaces)
* Followed by a value that must be all lowercase letters, numbers, or dashes.

The following @-rules are defined and its an error to use any other or to use one with a value that is not allowed:

* `@property-group:<name>` - allowed only on file-level comments. Declares that the file is a group of related custom
  properties called `<name>` (lowercase letters, digits, dashes). This name is the page id and the target for
  `@see:property-group:<name>` cross-references. Files sharing a name are merged into one page as subsections.
* `@visibility:` - allowed only on file-level comments (before the first block). 
  - `private` If this is set, the documentation must be hidden in a disclosure/summary/details closed by default.
* `@customization:` - allowed only on per-property  comments.  These should be rendered as a badge that we can later link to an
explanation. Allowed values:
  - `recommended` - means BLOK recommends the user override this value
  - `ok` - means that while BLOK doesn't recommend overriding this, it can be done and is designed to be overridden
  - `discouraged` - means that BLOK recommends you *not* override this value; it is an internal value meant to be re-used, not customized


## Phase 4- Parsing CSS docs

Here we parse comments out of the CSS to produce documentation.  The structure of the files determines
the structure of the documentation.  The results here will replace the hard-coded "Reference" section in
the nav with new sections, one for each directory in `src/css`

Thus, we will have three new sections after "Custom Properties": base, components, and utilities. The
output files will be in `/docs/reference/`

Inside each directory is an index.css that can be ignored for now, and two or more .css files. Each of
these files represents a subsection under its nav section and thus a separate page.  For exmaple, src/css/utilities/flex.css will represent the page Flex under Utilities.

Each .css file has a top level comment that is the documentation for that page. It must contain an
@category @-rule (see below for how they work).  Each .css file then contains one or more groups of
rules.  These groups are either a "group" or a "scale".  The group must be preceded by a comment that
contains either an @group or @scale @-rule.  All rules following are in that group or scale until the
next comment is found, or the end of the file is reached.

The output of the page should have one section for each group/scale, and then show the class names and
entire CSS for that class.  Keep the HTML minimal, I'll style it later.

The comments (both page/category and group/scale level) contain some @-rules that are cross-references
and should be replaced with links.  How to do that is documented below.

Each rule may be preceded by a comment. If so, this is the documentation for that rule and should be
included in the output.

### @-rules

`@-rules` are formatted like so:

```
@key:value:extra
```

* Starts with the literal `@`
* Followed by a key that must be all lowercase letters, numbers, or dashes.
* Followed by a literal colon (no spaces)
* Followed by a value that must be all lowercase letters, numbers, or dashes.
* Followed by an optional literal colon (no spaces)
* Followed by  optional characters called "extra" that can be anything.

Supported @-rules:

* `@category:<category>:<optional_title>` - indicates the category for the page.  `<category>` is the name and used for cross-references.  If `:<optional_title>` is included, the value of `<optional title>` is used verbatim as the title for that category/page.  If `:<optional_title>` is missing, the humanized form of the `<category>` is used.
* `@scale:<scale>:<optional_title>` - indicates a new group of classes represetning a scale.  `<scale>` is the name and used for cross-references.  If `:<optional_title>` is included, the value of `<optional title>` is used verbatim as the title for that scale.  If `:<optional_title>` is missing, the humanized form of the `<scale>` is used.
* `@group:<group>:<optional_title>` - indicates a new group of classes represetning a group.  `<group>` is the name and used for cross-references.  If `:<optional_title>` is included, the value of `<optional title>` is used verbatim as the title for that group.  If `:<optional_title>` is missing, the humanized form of the `<group>` is used.
* `@see:<ref>:<subref>` - a cross-reference that should be replaced with a link.
  - If `<ref>` is either "category", "group", "scale", "property-group", or "property-scale", this reference refers to another page/section:
    - For "category", `<subref>` is the name of the page to link to, e.g. `@see:category:flex` would refer to the page generated by `src/css/utilities/flex`.
    - For "group" or "scale", `<subref>` is the name of the group or scale and thus should link to
    the page containing that group/scale and also to the anchor for where it is on the page. For example,
    `@see:scale:border-radius` would link to the `border-radius` scale, found on the `border` page.
    - For "property-group", `<subref>` is the name of a Custom Properties page (declared with `@property-group:<name>`), e.g. `@see:property-group:semantic` links to the semantic properties page.
    - For "property-scale", `<subref>` is the name of a scale (subsection) within a Custom Properties page, e.g. `@see:property-scale:sizes` links to the `sizes` scale on the spacing page.
  - Otherwise, `<ref>` is verbatim text to be used as the link text to the URL at `<subref>`.

Inline use of `@see`:  Inside any text, the construct `{@see:<ref>:<subref>}` may be used.  You can
assume `<ref>` and `<subref>` will not contain the closing brace character.  When this construct is
encounted, it should be replaced by a link according to the rules above.

### Components (free-form pages)

Files in `src/css/components` (other than those declaring `@property-group`) are documented **free-form**,
because component rules style native elements and nested states rather than a flat list of classes:

* The file's top comment must contain exactly one `@category` (the page title and cross-reference name).
* Everything else in that top comment is the page body, written as Markdown. Use Markdown headings
  (`## Sizes`, `## States`) to organize the page; they become the page's "On this Page" TOC.
* `@example` blocks in the top comment render **in place** (in source order) as live previews of
  *literal* markup (no `{class}` placeholder expansion). Each preview is wrapped in a
  `<blok-docs-component-example>` element whose canvas carries the `BLOK` class, scoping component
  styles to the markup inside (so example bodies need no `BLOK` wrapper), and the element includes
  an always-on dark/light toggle that flips the preview's own `color-scheme` without affecting the page.
  The component's CSS itself is not rendered into the page.
* The "extension mechanism" of a component is documented with cross-references to property groups, e.g.
  `{@see:property-group:components}` for the button internal values and `{@see:property-group:semantic}`
  for the colors a component consumes.

### Other Constraints

Stuff in `src/css/base` does not have classes, but rules.  For these, show the docs followed by the rule
for now.

Base doesn't have groups or scales. This is OK, just include the rules and their docs anyway, without a
group or scale.


## Phase 5 - Recipes

Recipes are task-oriented pages: they start from a problem the user has and show how to solve it with
BLOK, possibly using several components or no particular component at all. They are *not* API
reference, so they are not derived from the CSS. They are authored Markdown.

* Recipes live in `site/recipes/`. Each `.md` file except `index.md` is one page. The filename is
the slug used in links and in `{@see:recipe:<slug>}` references. The first H1 is the page title and the
nav text. A leading numeric prefix (`01-`) only orders the nav and is stripped from the slug.
* `site/recipes/index.md` is the Recipes overview page. Its prose (minus the H1) is rendered above
an auto-generated list of every recipe.
* Recipe pages get their own sidebar: it lists only the recipes (Overview plus every recipe), and none of
the Docs sections. Docs pages do not list recipes in their sidebar. Both sidebars are generated at
build time; recipes are sorted by filename, so a numeric prefix controls order. Don't write nav by hand.
* Recipes are top-level navigation: the header links Docs and Recipes (`/recipes/index.html`).
Like `/docs/`, `/recipes/` is its own published section, so the source lives in `site/recipes/` and the
output in `docs/recipes/` — sibling to `docs/docs/`, not nested inside it. Both sections use the
three-column docs template (`isDocsPage` covers both).
There is no Tutorials section for now; it can be re-added later.
* A fenced code block whose info string includes `preview` (eg ```` ```html preview ````) renders the
same live, BLOK-scoped preview with a dark/light toggle that component reference pages use. This lives
in the Markdown renderer, so any authored page can use it. Markup is literal (no `{class}` expansion).
* Authored Markdown is run through `resolveInlineSee`, so `{@see:category:dialogs}`,
`{@see:property-group:semantic}`, and the rest of the reference documentation's cross-reference
vocabulary work in recipes too. Unknown references fail the build, just like reference pages.
* Reference docs can link to a recipe from CSS comments with `@see:recipe:<slug>` or inline
`{@see:recipe:<slug>}`.

Recipes are rendered with the standard three-column docs template, so they get the same left nav, the
same right-hand "On this Page" TOC (from their H2s), and the same eyebrow.

## Phase 6 - JavaScript

JSDoc in `src/js` generates a third published section, `/js/`, sibling to `/docs/` and `/recipes/`.
The header links all three. JavaScript pages use the standard three-column docs template with a
JavaScript-only sidebar grouping the generated pages into "Custom Elements", "Classes", and "Functions".

* `tools/js/js-docs.js` parses the `/** ... */` comments in `src/js`. One page is generated per
documented class or function; member comments become the page's Methods/Properties sections.
* `site/js/index.md` is the authored overview. Its H1 is the page title; its prose is rendered above
the generated list of every JavaScript page.
* The custom `@customElement <tag>` JSDoc tag marks a class as defining a custom element. Its page
shows a callout identifying it as a custom element and displays the tag in code font, e.g.
`<blok-i18n-message>`.
* `@attr {type} name - description` documents custom-element attributes and renders them under
"Attributes". `@property` is reserved for actual JavaScript properties. `@fires` documents events,
and `@param`/`@returns`/`@example` document methods and functions.
* `@see <ClassName>` and inline `{@link <ClassName>}` cross-reference another JavaScript page.
`@see <ClassName>#<member>` and `{@link <ClassName>#<member>}` link to a member. `external:<name>`
looks up a web-platform symbol in `tools/js/external-references.js` and links to its URL; an
undefined external reference fails the build.
* `@see category:<name>` and inline `{@see:category:<name>}` use the CSS reference vocabulary to link
a JavaScript page to its component documentation. For example, `Notification.js` links to the
notifications component page. The other `@see` reference kinds (group, scale, property-group,
property-scale, recipe) work the same way.
* Unknown JavaScript references or CSS references fail the build.
