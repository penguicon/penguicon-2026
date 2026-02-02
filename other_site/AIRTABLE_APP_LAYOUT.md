# Airtable App Layout Pattern

## Overview
The `airtable-app.njk` layout provides a shared foundation for all Airtable-driven interactive pages on the site. All components use unified `form-*` CSS classes for consistent styling across API-based pages.

## Usage
To create a new Airtable-driven page:

1. **Create the page markdown file** in `src/pages/`:
```markdown
---
layout: layouts/airtable-app.njk
title: Your Page Title
section: yourpage
date: Last Modified
permalink: /yourpage/index.html
---
```

2. **Create the component file** in `src/_includes/components/`:
The layout automatically includes `components/[fileSlug].njk` based on the page filename.
- For `dashboard.md` → includes `components/dashboard.njk`
- For `menuplan.md` → includes `components/menuplan.njk`
- For `newpage.md` → includes `components/newpage.njk`

3. **Use unified CSS classes** in your component:
Use `form-*` classes for consistent styling across all API-based pages:
- `form-container` - Main wrapper
- `form-login` - Login section
- `form-access-input` - Input fields
- `form-submit-button` - Submit buttons
- `form-alert` - Alert messages
- `form-main` - Main content area
- `form-field-container` - Field containers
- And many more...

## Benefits
- **Consistency**: All Airtable apps share the same layout structure and styling
- **Maintainability**: Changes to styling can be made in one place
- **Scalability**: Easy to add new Airtable-driven pages
- **Clean separation**: Layout concerns separated from component logic
- **Unified classes**: `form-*` prefix works for any API-based form interface

## Current Pages Using This Layout
- `/dashboard` - Attendee information management  
- `/menuplan` - Menu planning and grocery list generation

## Structure
```
src/
├── pages/
│   ├── dashboard.md      # Uses airtable-app.njk
│   └── menuplan.md       # Uses airtable-app.njk
├── _includes/
│   ├── layouts/
│   │   └── airtable-app.njk    # Shared layout
│   └── components/
│       ├── dashboard.njk       # Dashboard component
│       └── menuplan.njk        # Menu plan component
└── styles/
    └── main.css               # Shared styles
```
