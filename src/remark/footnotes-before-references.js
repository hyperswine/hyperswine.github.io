// Rehype plugin: move the footnote list that remark-footnotes emits so it sits
// under a "## Notes" heading, i.e. above "## References", instead of at the very
// end of the page.
//
// Why a plugin rather than hand-written HTML footnotes: MDX 1 (Docusaurus 2.2)
// already parses `[^1]` natively, so authors keep plain Markdown footnotes. But
// it always appends the generated <div class="footnotes"> as the last node of the
// document, which would put the notes after the bibliography. Re-ordering the
// hast tree once at build time keeps the Markdown native and the page order
// conventional (text, notes, references). Pages without a "notes" heading are
// left untouched, so this is a no-op everywhere else on the site.
function hasClass(node, name) {
  const cls = node && node.properties && node.properties.className
  return Array.isArray(cls) ? cls.includes(name) : cls === name
}

function footnotesBeforeReferences() {
  return (tree) => {
    const kids = tree.children || []
    const fnIndex = kids.findIndex((n) => n.type === "element" && hasClass(n, "footnotes"))
    if (fnIndex === -1) return
    const notesIndex = kids.findIndex(
      (n) => n.type === "element" && n.tagName === "h2" && n.properties && n.properties.id === "notes"
    )
    if (notesIndex === -1 || notesIndex > fnIndex) return
    const [footnotes] = kids.splice(fnIndex, 1)
    kids.splice(notesIndex + 1, 0, footnotes)
  }
}

module.exports = footnotesBeforeReferences
