import Script from "next/script";
import { GTM_ID, IS_CANONICAL_HOST } from "@/lib/site";
import { Tracking } from "./Tracking";

/**
 * Google Tag Manager, which loads GA4. Only on the production build of hitarthdesai.com, so
 * localhost and Vercel previews never send hits. Pages change without a full load, and GA4's
 * enhanced measurement records those history changes as page views, so none are sent by hand.
 * <Tracking /> adds the custom events; in development it only logs them to the console.
 */
export function Analytics() {
  if (!IS_CANONICAL_HOST) return process.env.NODE_ENV === "development" ? <Tracking /> : null;
  return (
    <>
      <noscript>
        <iframe
          src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
          height="0"
          width="0"
          style={{ display: "none", visibility: "hidden" }}
        />
      </noscript>
      <Script id="gtm" strategy="afterInteractive">
        {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`}
      </Script>
      <Tracking />
    </>
  );
}
