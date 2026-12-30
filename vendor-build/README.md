# How `vendor/editor.js` and `vendor/supabase.js` were made

The app loads no scripts from outside servers. These two files are self-hosted copies:

- `vendor/editor.js`: the TipTap editor + Yjs + chrono-node, bundled with esbuild (exact versions pinned in `package.json`).
- `vendor/supabase.js`: `node_modules/@supabase/supabase-js/dist/umd/supabase.js`.

To rebuild (only when you want to upgrade a library, and test the editor afterwards):

    npm install
    npx esbuild entry.js --bundle --format=esm --minify --target=es2020 --legal-comments=none --outfile=editor.js
    cp node_modules/@supabase/supabase-js/dist/umd/supabase.js supabase.js

Then copy both into `vendor/` and bump the `?v=` in `index.html`. Built with: @tiptap 3.31.3, yjs 13.6.33, chrono-node 2.10.4, supabase-js 2.121.0.
