export interface User {
  id: number;
  email: string;
  password_hash: string;
  api_key: string;
  created_at: string;
}

export interface Domain {
  id: number;
  user_id: number;
  domain: string;
  created_at: string;
}

export interface Template {
  id: number;
  domain_id: number;
  name: string;
  url_pattern: string;
  layout: string;
  priority: number;
  created_at: string;
}

export interface TemplateLayout {
  width: number;
  height: number;
  background: string;
  elements: LayoutElement[];
}

export interface LayoutElement {
  type: "text" | "image";
  field?: string;
  value?: string;
  x: number;
  y: number;
  fontSize?: number;
  color?: string;
  maxWidth?: number;
  maxLines?: number;
  width?: number;
  height?: number;
}

export interface PageMetadata {
  "og:title"?: string;
  "og:description"?: string;
  "og:image"?: string;
  "og:site_name"?: string;
  "og:url"?: string;
  favicon?: string;
  title?: string;
  description?: string;
  [key: string]: string | undefined;
}
