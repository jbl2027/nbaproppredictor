
## Add Info Button with How-To & Disclaimers Modal

### Overview

Add a circular info icon button in the header of both pages, positioned to the left of the Instagram icon. When clicked, it opens a scrollable modal dialog containing the full explanation text and disclaimers provided.

### Technical Approach

Both pages already have:
- `useState` imported
- `lucide-react` imported
- The existing `src/components/ui/dialog.tsx` component available

The implementation adds:
1. A new `infoOpen` state boolean to toggle the dialog
2. An `Info` icon button from `lucide-react` in the header, styled to match the Instagram icon
3. A `Dialog` + `DialogContent` modal with scrollable content split into clear sections

### Files Changed

**`src/pages/Index.tsx`**
- Import `Info` from `lucide-react`
- Import `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle` from `@/components/ui/dialog`
- Add `const [infoOpen, setInfoOpen] = useState(false)`
- In the `<header>`, before the Instagram link, add the Info button and Dialog:

```tsx
<div className="ml-auto flex items-center gap-3">
  <button onClick={() => setInfoOpen(true)} className="text-text3 hover:text-foreground transition-colors" aria-label="How it works">
    <Info size={22} />
  </button>
  <a href="https://www.instagram.com/prop.predictor/" ...>
    <Instagram size={22} />
  </a>
</div>

<Dialog open={infoOpen} onOpenChange={setInfoOpen}>
  <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
    <DialogHeader>
      <DialogTitle>How Prop Predictor Works</DialogTitle>
    </DialogHeader>
    {/* full content */}
  </DialogContent>
</Dialog>
```

**`src/pages/BestBets.tsx`**
- Same changes as above, identical implementation

### Modal Content Structure

The modal will render all provided text, organized into sections with visual separators:
1. **How to Use the Best Bets Board** — 4 sub-steps
2. **How to Use the Manual Predictor** — 4 sub-steps
3. **Disclaimers & Responsible Use** — 4 bullet points

Each section header will be styled prominently, with sub-items using clear typography matching the app's existing style.

### No backend or database changes required
