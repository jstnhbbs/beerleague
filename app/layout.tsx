import type { Metadata } from 'next'
import '@fontsource-variable/roboto/wght.css'
import '@fontsource-variable/roboto/wght-italic.css'
import '@fontsource/young-serif/400.css'
import './globals.css'
import AppNavigation from '@/components/AppNavigation'
import { ThemeProvider } from '@/components/ThemeProvider'

export const metadata: Metadata = {
    metadataBase: new URL('https://thebeerleague.vercel.app'),
    title: 'Beer League Almanac',
    description: 'Interactive fantasy football league history for Beer League',
}

export default function RootLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <html lang="en" suppressHydrationWarning>
            <body suppressHydrationWarning>
                <script
                    dangerouslySetInnerHTML={{
                        __html: `
                            (function() {
                                try {
                                    var stored = localStorage.getItem('theme');
                                    if (stored === 'light' || stored === 'dark') {
                                        document.documentElement.setAttribute('data-theme', stored);
                                    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
                                        document.documentElement.setAttribute('data-theme', 'dark');
                                    } else {
                                        document.documentElement.setAttribute('data-theme', 'light');
                                    }
                                } catch (e) {}
                            })();
                        `,
                    }}
                />
                <ThemeProvider>
                    <AppNavigation />
                    <main>{children}</main>
                </ThemeProvider>
            </body>
        </html>
    )
}
