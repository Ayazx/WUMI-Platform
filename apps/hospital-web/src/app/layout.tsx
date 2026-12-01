import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const geistSans = localFont({
  src: [
    { path: "./fonts/geist-latin.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/geist-latin-ext.woff2", weight: "100 900", style: "normal" },
  ],
  variable: "--font-geist-sans",
});

const geistMono = localFont({
  src: [
    { path: "./fonts/geist-mono-latin.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/geist-mono-latin-ext.woff2", weight: "100 900", style: "normal" },
  ],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: { default: "Wumi workstation", template: "%s · Wumi" },
  description: "Clinical workstation for Wumi Health facilities.",
  icons: {
    icon: [
      { url: "/favicon-64.png", sizes: "64x64", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var p=location.pathname||'/';var isAuth=/^\\/(login|register|unavailable)(\\/|$)/.test(p);var readCookie=function(n){var m=document.cookie.match(new RegExp('(?:^|; )'+n.replace(/([.$?*|{}()[\\]\\\\/+^])/g,'\\\\$1')+'=([^;]*)'));return m?decodeURIComponent(m[1]):null;};var writeSiteCookie=function(v){var c='wumi_site_theme='+encodeURIComponent(v)+'; Path=/; Max-Age=31536000; SameSite=Lax';if(location.hostname&&location.hostname.endsWith('wumihealth.com')){c+='; Domain=.wumihealth.com; Secure';}document.cookie=c;};var qp=new URLSearchParams(location.search).get('theme');if(qp==='light'||qp==='dark'){writeSiteCookie(qp);}if(isAuth){var st=(qp==='light'||qp==='dark')?qp:(readCookie('wumi_site_theme')==='light'?'light':'dark');document.documentElement.dataset.theme=st;}else{var saved=localStorage.getItem('wumi-theme');var valid=saved==='light'||saved==='sky'||saved==='navy'||saved==='dark';var fb=readCookie('wumi_site_theme')==='light'?'light':'dark';document.documentElement.dataset.theme=valid?saved:fb;}}catch(e){document.documentElement.dataset.theme='dark';}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-surface text-ink">{children}</body>
    </html>
  );
}
