# VindiEducation in VindiStream

VindiEducation is rendered as a feature of the main VindiStream single-page app, not as a second app shell.

## Shared navigation and theme

- `/vindi-edu/*` is handled by the main router and mounts the standard VindiStream `Index`.
- VindiStream's existing theme, top navigation, sidebar, footer, query client, and shared UI providers remain active.
- The VindiEducation link in the VindiStream navigation opens `/vindi-edu` and shows the active state while the education view is open.
- VindiEducation renders its role-based dashboards and school social wall without a second header or sidebar. Its landing-page navigation is also hidden in embedded mode.
- A signed-in VindiStream user is provisioned as a Vindi-Edu student automatically; no second login is needed. Students can request teacher access (with school approval), become a parent, or create their own school administrator portal.

## Authentication and education features

The education feature retains its own school-profile and role logic through its `AuthProvider`. It is nested inside VindiStream's authenticated app, allowing the existing VindiStream authentication integration and education-specific accounts to continue working.

Direct routes such as `/vindi-edu/social-wall` continue to resolve inside the shared app router.

## Main implementation files

- `src/App.tsx` routes education URLs through the main app.
- `src/contexts/AppContext.tsx` selects the education view for direct education URLs.
- `src/components/AppLayout.tsx` renders the education feature within the shared VindiStream layout.
- `src/components/VindiEducationWrapper.tsx` loads the feature within the shared providers.
- `src/components/vindi-edu/src/App.tsx` and `src/components/vindi-edu/src/components/AppLayout.tsx` enable embedded rendering without a second app shell.
- `src/components/vindi-edu/supabase/migrations/0051_shared_vindistream_education_accounts.sql` provisions student profiles and handles role upgrades.
