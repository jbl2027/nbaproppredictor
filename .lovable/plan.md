

## Fix Auth Page Title: Dynamic "Log In" / "Sign Up"

The page heading is hardcoded to "Log In". It should switch to "Sign Up" when the user toggles to the sign-up form.

### Change

**File: `src/pages/Auth.tsx`**

Update the heading text from the static `"Log In"` to a dynamic expression:

```
{isSignUp ? "Sign Up" : "Log In"}
```

This is a one-line change on the `<h1>` element (currently around line 57).

