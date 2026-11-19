import Script from "next/script";

/** Google Analytics 4 — loaded only when an admin has set a valid measurement ID in Settings. */
export function Analytics({ id }: { id: string | null | undefined }) {
  if (!id || !/^G-[A-Z0-9]{4,20}$/.test(id)) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
      <Script id="ga4" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${id}',{anonymize_ip:true});`}
      </Script>
    </>
  );
}
