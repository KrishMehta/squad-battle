export interface Choice {
  key: string;
  label: string;
  detail?: string;
  featured?: boolean;
  disabled?: boolean;
}

export interface Prompt {
  heading: string;
  tag: string;
  body?: string;
  choices: Choice[];
  initial?: string;
  sources?: string[];
  hint?: string;
  art?: 'shutters' | 'ward' | 'floor' | 'field' | 'mount' | 'pair';
}

export const action = (key: string, label: string, detail?: string, featured = false, disabled = false): Choice =>
  ({ key, label, detail, featured, disabled });
export const back = action('back', 'Back');
export const resume = action('resume', 'Return');
