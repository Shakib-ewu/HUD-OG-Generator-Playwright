import ogs from "open-graph-scraper";
import type { PageMetadata } from "../types";

const urlValidatorSettings = {
  allow_fragments: true,
  allow_protocol_relative_urls: false,
  allow_query_components: true,
  allow_trailing_dot: false,
  allow_underscores: false,
  protocols: ["http", "https"],
  require_host: true,
  require_port: false,
  require_protocol: false,
  require_tld: false,
  require_valid_protocol: true,
  validate_length: true,
};

export async function fetchMetadata(url: string): Promise<PageMetadata> {
  const fullUrl = url.startsWith("http") ? url : `http://${url}`;

  try {
    const { result } = await ogs({ url: fullUrl, timeout: 10000, urlValidatorSettings });

    const metadata: PageMetadata = {};

    if (result.ogTitle) metadata["og:title"] = result.ogTitle;
    if (result.ogDescription) metadata["og:description"] = result.ogDescription;
    if (result.ogSiteName) metadata["og:site_name"] = result.ogSiteName;
    if (result.ogUrl) metadata["og:url"] = result.ogUrl;

    if (result.ogImage && result.ogImage.length > 0) {
      metadata["og:image"] = result.ogImage[0].url;
    }

    if (result.favicon) {
      let favicon = result.favicon;
      if (favicon.startsWith("/")) {
        const urlObj = new URL(fullUrl);
        favicon = `${urlObj.protocol}//${urlObj.host}${favicon}`;
      }
      metadata.favicon = favicon;
    }

    // Fallback: use <title> tag if og:title not present
    if (!metadata["og:title"] && result.dcTitle) {
      metadata["og:title"] = result.dcTitle;
    }

    if (!metadata["og:description"] && result.dcDescription) {
      metadata["og:description"] = result.dcDescription;
    }

    // Store raw title/description for further fallback
    if (result.ogTitle) metadata.title = result.ogTitle;
    if (result.ogDescription) metadata.description = result.ogDescription;

    return metadata;
  } catch (error) {
    // Return empty metadata on failure rather than crashing
    return {};
  }
}
