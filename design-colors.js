// Tailwind v3 adapter. The CSS variables in src/theme define the palette.
const brand = (name) => `rgb(var(--brand-${name}-rgb) / <alpha-value>)`;
const ui = (name) => `rgb(var(--color-${name}-rgb) / <alpha-value>)`;
const sidebar = (name) => `rgb(var(--sidebar-${name}-rgb) / <alpha-value>)`;

export const designColors = {
  primary: {
    DEFAULT: ui('primary'),
    hover: ui('primary-hover'),
    active: ui('primary-active'),
    foreground: ui('primary-foreground'),
    subtle: ui('selected'),
    soft: ui('selected'),
  },
  brand: {
    50: brand('surface'),
    100: brand('subtle'),
    200: brand('border'),
    300: brand('light'),
    400: brand('muted'),
    500: ui('primary'),
    600: ui('primary-hover'),
    700: brand('primary'),
    800: brand('deep'),
    900: brand('deep'),
    surface: brand('surface'),
    subtle: brand('subtle'),
    border: brand('border'),
    accent: brand('accent'),
    muted: brand('muted'),
    light: brand('light'),
    deep: brand('deep'),
  },
  link: { DEFAULT: ui('link'), hover: ui('link-hover') },
  focus: ui('focus'),
  selected: ui('selected'),
  'control-border': ui('control-border'),
  'text-primary': ui('text-primary'),
  'text-secondary': ui('text-secondary'),
  'ui-border': ui('border'),
  'ui-surface': ui('surface'),
  'ui-background': ui('background'),
  'ui-neutral': ui('neutral'),
  data: { primary: ui('data-primary'), secondary: ui('data-secondary'), tertiary: ui('data-tertiary') },
  info: { DEFAULT: ui('info'), subtle: ui('info-subtle'), border: ui('info-border') },
  success: { DEFAULT: ui('success'), subtle: ui('success-subtle'), border: ui('success-border') },
  warning: { DEFAULT: ui('warning'), subtle: ui('warning-subtle'), border: ui('warning-border') },
  danger: { DEFAULT: ui('danger'), subtle: ui('danger-subtle'), border: ui('danger-border') },
  sidebar: {
    DEFAULT: sidebar('background'),
    foreground: sidebar('foreground'),
    icon: sidebar('icon'),
    hover: sidebar('hover-background'),
    active: sidebar('active-background'),
    'active-foreground': sidebar('active-foreground'),
    border: sidebar('border'),
  },
};

