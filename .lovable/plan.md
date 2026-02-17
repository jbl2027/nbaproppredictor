

## Add Logo and Recolor UI to Match

The logo features a dark navy background with a gradient bar chart in **blue, cyan/teal, and green** tones with a white arrow. The current UI uses an **orange** primary color scheme -- this plan shifts everything to a **blue-teal** palette that matches the logo.

### 1. Add Logo to Top-Left

- Copy the uploaded image to `src/assets/logo.png`
- Update the header in `Index.tsx`, `BestBets.tsx`, and `Auth.tsx` to show the logo in the top-left, with the title beside it (instead of centered-only)
- The header layout becomes: `[logo] [title + subtitle]` left-aligned, with navigation below

### 2. Recolor the CSS Variables (`src/index.css`)

Shift from orange (hue 24) to a blue-teal scheme:

| Variable | Current (Orange) | New (Blue-Teal) |
|----------|-----------------|-----------------|
| `--primary` | `24 95% 53%` | `200 80% 50%` (bright blue) |
| `--accent` | `24 90% 60%` | `170 70% 50%` (teal/cyan) |
| `--ring` | `24 95% 53%` | `200 80% 50%` |
| `--sidebar-primary` | `24 95% 53%` | `200 80% 50%` |
| `--sidebar-ring` | `24 95% 53%` | `200 80% 50%` |
| `--nba-blue` | kept | kept |
| `--nba-green` | kept | kept |

### 3. Update Hardcoded Orange References

- **`Index.tsx`** and **`Auth.tsx`**: The "Run Projection" and "Sign In" buttons use `from-primary to-[hsl(24,90%,42%)]` -- update the gradient stop to match the new blue hue (`hsl(200,80%,35%)`)
- **`src/index.css`**: Update `.glow-orb-orange` class to use the new primary blue color
- **`.gradient-title`**: Update gradient from foreground-to-accent to use the new teal accent

### 4. Files Changed

- `src/assets/logo.png` (new -- copied from upload)
- `src/index.css` -- CSS variable recolor + glow orb update
- `src/pages/Index.tsx` -- logo in header, button gradient fix
- `src/pages/BestBets.tsx` -- logo in header
- `src/pages/Auth.tsx` -- logo on auth page, button gradient fix
- `src/components/AppNavigation.tsx` -- no changes needed (uses `bg-primary` which auto-updates)

### Technical Details

The recolor is almost entirely CSS-variable-driven, so most components (cards, badges, borders, nav tabs, spinner) update automatically. Only the few hardcoded `hsl(24,...)` gradient stops in button styles need manual updates.

