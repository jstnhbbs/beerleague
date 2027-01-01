import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'

const font = (file: string) => readFile(join(process.cwd(), 'lib/assets', file))

/** Green hall-of-fame card used for every shared picture. */
export async function shareCard(body: React.ReactNode) {
    const [display, text] = await Promise.all([font('young-serif.woff'), font('roboto.woff')])
    return new ImageResponse(
        <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', padding: '52px 64px 44px',
            color: '#f6f3e6', fontFamily: 'Text', backgroundImage: 'linear-gradient(150deg, #15503a, #0c3023 75%)' }}>
            <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center' }}>{body}</div>
            <div style={{ display: 'flex', fontFamily: 'Display', fontSize: 30 }}>
                <span>Beer League</span><span style={{ color: '#f0b94a', marginLeft: 10 }}>Almanac</span>
            </div>
        </div>,
        { width: 1200, height: 630, headers: { 'cache-control': 'public, max-age=300, s-maxage=300' },
            fonts: [{ name: 'Display', data: display, weight: 400 }, { name: 'Text', data: text, weight: 400 }] }
    )
}
