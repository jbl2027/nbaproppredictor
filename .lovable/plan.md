
## Add Instagram Icon to Header

Both pages (`src/pages/BestBets.tsx` and `src/pages/Index.tsx`) have a `<header>` element with `flex items-center gap-4 mb-X`. The plan is to add an Instagram link that floats to the far right using `ml-auto`.

### Changes

**`src/pages/BestBets.tsx`** and **`src/pages/Index.tsx`**

In each file:
1. Import `Instagram` from `lucide-react`
2. In the `<header>` element, add an `<a>` tag after the title `<div>` with `ml-auto` to push it to the right:

```tsx
import { Instagram } from "lucide-react";

// Inside <header>:
<a
  href="https://www.instagram.com/prop.predictor/"
  target="_blank"
  rel="noopener noreferrer"
  className="ml-auto text-text3 hover:text-foreground transition-colors"
  aria-label="Instagram"
>
  <Instagram size={22} />
</a>
```

### No other files changed

The `AppNavigation` component sits below the header, so no changes needed there.
