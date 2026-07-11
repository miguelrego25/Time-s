---
name: Artisanal Operations
colors:
  surface: '#f9f9ff'
  surface-dim: '#d3daea'
  surface-bright: '#f9f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f0f3ff'
  surface-container: '#e7eefe'
  surface-container-high: '#e2e8f8'
  surface-container-highest: '#dce2f3'
  on-surface: '#151c27'
  on-surface-variant: '#554336'
  inverse-surface: '#2a313d'
  inverse-on-surface: '#ebf1ff'
  outline: '#887364'
  outline-variant: '#dbc2b0'
  surface-tint: '#904d00'
  primary: '#8d4b00'
  on-primary: '#ffffff'
  primary-container: '#b15f00'
  on-primary-container: '#fffbff'
  inverse-primary: '#ffb77d'
  secondary: '#575e70'
  on-secondary: '#ffffff'
  secondary-container: '#d9dff5'
  on-secondary-container: '#5c6274'
  tertiary: '#825100'
  on-tertiary: '#ffffff'
  tertiary-container: '#a36700'
  on-tertiary-container: '#fffbff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffdcc3'
  primary-fixed-dim: '#ffb77d'
  on-primary-fixed: '#2f1500'
  on-primary-fixed-variant: '#6e3900'
  secondary-fixed: '#dce2f7'
  secondary-fixed-dim: '#c0c6db'
  on-secondary-fixed: '#141b2b'
  on-secondary-fixed-variant: '#404758'
  tertiary-fixed: '#ffddb8'
  tertiary-fixed-dim: '#ffb95f'
  on-tertiary-fixed: '#2a1700'
  on-tertiary-fixed-variant: '#653e00'
  background: '#f9f9ff'
  on-background: '#151c27'
  surface-variant: '#dce2f3'
typography:
  display:
    fontFamily: Inter
    fontSize: 48px
    fontWeight: '700'
    lineHeight: '1.1'
    letterSpacing: -0.04em
  headline-lg:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '600'
    lineHeight: '1.2'
    letterSpacing: -0.03em
  headline-lg-mobile:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.2'
  headline-md:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.3'
    letterSpacing: -0.02em
  headline-sm:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: '1.4'
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.5'
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: '1.4'
    letterSpacing: 0.01em
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: '1.2'
    letterSpacing: 0.03em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  gutter: 20px
  margin: 24px
  container-max: 1280px
---

## Brand & Style

This design system is built for the modern bakery workforce—balancing the warmth of artisanal craft with the precision of high-performance SaaS. The aesthetic is **Modern Minimalist**, drawing heavy inspiration from the utility of developer tools and the refinement of premium fintech interfaces.

The brand personality is professional, fast, and effortless. It avoids the cluttered "industrial" look of legacy workforce software in favor of high whitespace, subtle depth, and a focused editorial feel. The goal is to make complex scheduling and labor management feel as light and intentional as the baking process itself.

## Colors

The palette is anchored by "Warm Amber," a sophisticated primary hue that evokes golden-brown crusts and morning light. This is paired with a deep charcoal (Slate 900) for high-contrast typography and a range of technical grays.

### Surface Strategy
- **Background**: Pure white for the primary canvas.
- **Surface Sunken**: Used for sidebar navigation, empty states, or well-defined layout containers to provide contrast against the main content.
- **Surface Raised**: Pure white with subtle shadows for cards and modals.

### Status Semantic System
- **Emerald (Success)**: Used for published schedules and fulfilled shifts.
- **Amber (Warning/Draft)**: Used for draft states, pending approvals, or unassigned shifts.
- **Rose (Error)**: Used for scheduling conflicts, overtime alerts, or missed clock-ins.
- **Slate (Draft/Secondary)**: Used for archived or inactive states.

## Typography

This design system utilizes **Inter** across all roles to maintain a clean, systematic, and highly legible interface. The scale is strictly enforced to create clear information hierarchies, essential for dense data environments like shift calendars and payroll logs.

- **Contrast**: High contrast between headers (SemiBold/Bold with tight letter-spacing) and body text (Regular).
- **Numbers**: Use tabular numerals (`tnum`) for tables, shift times, and financial data to ensure vertical alignment.
- **Labels**: Small, uppercase labels are used for metadata and category headers to provide a structural "frame" to the content.

## Layout & Spacing

The layout follows a **Fixed-Fluid hybrid grid**. Main application containers are fluid to maximize screen real estate for complex dashboards, while internal content modules adhere to a 12-column grid.

- **The 4px Rule**: All spacing increments are multiples of 4px to ensure visual rhythm.
- **Whitespace**: Generous internal padding within cards (min 24px) to prevent the "claustrophobic" feel typical of workforce management tools.
- **Responsive Behavior**: On mobile, margins reduce to 16px and multi-column grids collapse to a single stack. Horizontal scrolling is reserved strictly for large data tables.

## Elevation & Depth

This design system uses a combination of **low-contrast outlines** and **ambient shadows** to create a sophisticated, layered look.

- **Level 0 (Base)**: Background surface. No shadow.
- **Level 1 (Cards)**: 1px border (`border-subtle`) with a very soft, diffused shadow: `0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px -1px rgba(0, 0, 0, 0.05)`.
- **Level 2 (Popovers/Dropdowns)**: 1px border with a medium shadow: `0 10px 15px -3px rgba(0, 0, 0, 0.1)`.
- **Level 3 (Modals)**: 1px border with a high-depth shadow: `0 20px 25px -5px rgba(0, 0, 0, 0.1)`.

Use Backdrop blurs (8px) on modal overlays and sticky headers to maintain a sense of context and "glassy" modernism.

## Shapes

The shape language is welcoming yet precise. A consistent **12px (0.75rem)** radius is the standard for most containers, creating a "soft-square" aesthetic that feels premium and approachable.

- **Small elements** (Inputs, Buttons): Use 8px (0.5rem).
- **Medium elements** (Cards, Modals): Use 12px (0.75rem).
- **Large elements** (Main Content Areas): Use 16px (1rem).
- **Status Chips**: Fully rounded (Pill-shaped) to distinguish them from interactive buttons.

## Components

### Buttons
- **Primary**: Solid Warm Amber (#D97706) with white text. Subtle inner-top-glow for a tactile feel.
- **Secondary**: White background with a `border-subtle` and charcoal text. Subtle lift on hover.
- **Ghost**: No border or background. Amber text for actions, Charcoal for navigation.

### Cards
- **Structure**: 1px `border-subtle`, 12px border-radius, Level 1 shadow.
- **Hover State**: Transition to a slightly darker border (`border-moderate`) or a very subtle background tint.

### Input Fields
- **Default**: 8px radius, `border-subtle`. Focus state uses a 2px outer ring in Warm Amber with 20% opacity.
- **Labels**: Should always sit above the input field in `label-md` weight.

### Data Tables
- **Styling**: Minimalist. No vertical borders. Headers in `label-sm` with a light gray background tint. Row hover states are essential for readability in dense schedules.

### Chips/Badges
- **Status**: Use low-opacity background tints of the semantic colors (e.g., Success is Emerald text on a 10% Emerald background) with no borders.