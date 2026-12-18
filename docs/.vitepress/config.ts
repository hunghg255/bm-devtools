import { defineConfig } from 'vitepress'
import pkg from '../../package.json' with { type: 'json' }
import { rawAssets } from '../../scripts/raw-assets.ts'

const REPO = 'https://github.com/hunghg255/bm-devtools'
// GitHub Pages serves the site from /<repo>/ — the workflow passes DOCS_BASE
const base = process.env.DOCS_BASE || '/'

export default defineConfig({
  lang: 'vi-VN',
  title: 'bm-devtools',
  description:
    'DevTools chạy ngay trong trang web — Console, Elements, Network, Storage. Nhẹ, không dependency.',
  base,
  cleanUrls: true,
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}logo.svg` }],
    ['meta', { name: 'theme-color', content: '#2563eb' }],
  ],
  themeConfig: {
    logo: '/logo.svg',
    nav: [
      { text: 'Hướng dẫn', link: '/guide/getting-started', activeMatch: '/guide/' },
      { text: 'Playground', link: '/playground' },
      {
        text: `v${pkg.version}`,
        items: [
          { text: 'Changelog', link: `${REPO}/blob/main/CHANGELOG.md` },
          { text: 'npm', link: 'https://www.npmjs.com/package/bm-devtools' },
        ],
      },
    ],
    sidebar: {
      '/guide/': [
        {
          text: 'Bắt đầu',
          items: [
            { text: 'Cài đặt & dùng nhanh', link: '/guide/getting-started' },
            { text: 'Nhúng vào Drawer / Modal', link: '/guide/embedding' },
          ],
        },
        {
          text: 'Tham khảo',
          items: [
            { text: 'Tuỳ chọn', link: '/guide/options' },
            { text: 'API', link: '/guide/api' },
            { text: 'Tự viết tool', link: '/guide/custom-tools' },
          ],
        },
        {
          text: 'Khác',
          items: [
            { text: 'Hiệu năng', link: '/guide/performance' },
            { text: 'Playground', link: '/playground' },
          ],
        },
      ],
    },
    socialLinks: [{ icon: 'github', link: REPO }],
    search: { provider: 'local' },
    editLink: { pattern: `${REPO}/edit/main/docs/:path`, text: 'Sửa trang này trên GitHub' },
    outline: { label: 'Trên trang này', level: [2, 3] },
    docFooter: { prev: 'Trang trước', next: 'Trang sau' },
    darkModeSwitchLabel: 'Giao diện',
    sidebarMenuLabel: 'Menu',
    returnToTopLabel: 'Lên đầu trang',
    footer: { message: 'Phát hành theo giấy phép MIT.' },
  },
  vite: {
    plugins: [rawAssets()],
    define: { __VERSION__: JSON.stringify(pkg.version) },
  },
})
