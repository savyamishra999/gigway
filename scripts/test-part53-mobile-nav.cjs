// Execute actual navbar markup and route selection with deterministic identity.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const React = require('react');
const { moduleAt, walk, def } = require('./test-makkhan-pass2.cjs');
const hooks = { ...React, useState: v => [v, () => {}], useEffect() {} };
function navbar(pathname, signedIn = true, profile = null, scope) {
  let pushes = 0;
  const loaded = moduleAt('components/layout/ModernNavbar.tsx', {
    react: hooks, 'next/image': def('img'), 'next/link': def('a'),
    '@/components/ui/media-image': { MediaImage: 'img' },
    '@/components/notifications/ActivityProvider': { ActivityBadge: () => null },
    '@/components/marketplace/MarketplaceMode': def(() => null),
    '@/components/onboarding/SwitchRole': def(() => null),
    'next/navigation': { usePathname: () => pathname, useRouter: () => ({ push() { pushes++; } }) },
    'lucide-react': new Proxy({}, { get: (_, name) => name }),
    '@/lib/auth/return-to': { authenticatedRootDestination: () => null, loginHref: () => '/login' },
    '@/lib/auth/isolated-screen': moduleAt('lib/auth/isolated-screen.ts', {}),
    '@/lib/async': {}, '@/lib/supabase/client': { createClient: () => ({}) },
    '@/components/layout/AuthUiProvider': { useAuthUi: () => ({ user: signedIn ? { id: 'qa' } : null, profile }) },
    '@/components/moments/MomentExperience': { MomentHeader: () => null },
  });
  const tree = loaded.default({ moment: null, scope });
  return { tree, active: loaded.isMobileTabActive, pushes: () => pushes };
}
const expected = ['/home', '/network', '/create', '/work', '/profile'];
for (const route of [...expected, '/social/create', '/jobs/new', '/projects/new', '/gigs/new', '/jobs/abc', '/create-other']) {
  const f = navbar(route);
  const nav = walk(f.tree, n => n.props?.['data-mobile-navigation'] !== undefined)[0];
  const tabs = walk(nav, n => n.props?.href);
  const desktop = walk(f.tree, n => n.type === 'nav' && n.props?.className?.includes('hidden lg:flex'))[0];
  assert.deepEqual(walk(desktop, n => n.props?.href).map(n => n.props.href), ['/home', '/network', '/work', '/partners']);
  assert.deepEqual(tabs.map(n => n.props.href), expected);
  assert.deepEqual(tabs.map(n => n.props['aria-label']), ['Home', 'Network', 'Create', 'Work', 'Profile']);
  assert.ok(tabs.every(n => !n.props.onClick && n.props.prefetch === false));
  assert.equal(f.pushes(), 0);
  assert.match(nav.props.className, /grid-cols-5.*safe-area-inset-bottom.*lg:hidden/);
  assert.match(nav.props.className, /z-30/);
  const circle = walk(nav, n => n.props?.['data-mobile-create'] !== undefined)[0];
  assert.match(circle.props.className, /-top-4.*h-14 w-14.*rounded-full/);
  assert.equal(tabs[2].props['aria-current'], f.active(route, '/create') ? 'page' : undefined);
  assert.ok(tabs.every(n => /focus-visible:ring-2/.test(n.props.className)));
  assert.ok(tabs.filter(n => n.props['aria-current']).length <= 1);
}
const { active } = navbar('/create');
for (const route of ['/social/create', '/jobs/new', '/projects/new', '/gigs/new', '/create']) assert.equal(active(route, '/create'), true);
for (const route of ['/projects/project-id', '/gigs/gig-id', '/jobs/newspaper', '/social/glimps/create']) assert.equal(active(route, '/create'), false);
assert.equal(walk(navbar('/home', false).tree, n => n.props?.['data-mobile-navigation'] !== undefined).length, 0);
const guest = navbar('/', false).tree;
assert.deepEqual(walk(guest, n => n.props?.href).map(n => n.props.href), ['/', '/login', '/signup']);
for (const route of ['/login', '/signup']) {
  const tree = navbar(route).tree;
  assert.equal(walk(tree, n => n.type === 'nav').length, 0);
  assert.equal(walk(tree, n => n.props?.href).length, 2);
}
for (const route of ['/', '/login', '/signup', '/onboarding/profile', '/onboarding/setup/freelancer', '/dashboard', '/dashboard/wallet', '/admin', '/admin/payouts']) {
  assert.equal(navbar(route, true, null, 'site').tree, null, route);
}
for (const route of ['/dashboard/employer', '/dashboard/wallet', '/dashboard/consultant/talent']) {
  const tree = navbar(route).tree;
  const nav = walk(tree, n => n.props?.['aria-label'] === 'Dashboard navigation')[0];
  assert.deepEqual(walk(nav, n => n.props?.href).map(n => n.props.children.at(-1)), ['Home', 'Work / Gigs', 'Share & Earn', 'Wallet']);
  assert.equal(walk(tree, n => n.props?.['data-mobile-navigation'] !== undefined).length, 0);
}
const source = fs.readFileSync('components/layout/ModernNavbar.tsx', 'utf8');
assert.doesNotMatch(source.slice(source.indexOf('{MOBILE_TABS.map')), /router.push|onClick|Date.now|Math.random|innerWidth|localStorage|sessionStorage|navigator/);
assert.match(fs.readFileSync('app/layout.tsx', 'utf8'), /pb-\[calc\(6rem\+env\(safe-area-inset-bottom\)\)\] lg:pb-0/);
console.log('Part 5.3 actual navbar: order, routes, single Link path, labels, active boundaries, focus, CSS breakpoint and safe area PASS.');

for (const route of ['/u/owner', '/u/other']) {
  const tree = navbar(route, true, { username: 'owner' }).tree;
  const nav = walk(tree, n => n.props?.['data-mobile-navigation'] !== undefined)[0];
  const selected = walk(nav, n => n.props?.['aria-current'] === 'page');
  assert.equal(selected.length, route === '/u/owner' ? 1 : 0);
  if (selected.length) assert.equal(selected[0].props['aria-label'], 'Profile');
}

(async () => {
  for (const kind of ['guest', 'owner', 'missing', 'error']) {
    let reads = 0;
    const db = { from(table) { assert.equal(table, 'profiles'); return {
      select(fields) { reads++; assert.equal(fields, 'username'); return this },
      eq(key, id) { assert.equal(key, 'id'); assert.equal(id, 'qa'); return this },
      async maybeSingle() { return { data: kind === 'missing' ? null : { username: 'owner' }, error: kind === 'error' ? Error('failed') : null } }
    } } };
    const page = moduleAt('app/profile/page.tsx', {
      '@/lib/auth/server': { getViewer: async () => kind === 'guest' ? null : { id: 'qa' }, loginForCurrent: async () => '/login?next=/profile' },
      '@/lib/supabase/server': { createClient: async () => db },
      'next/navigation': { redirect(href) { throw Error('redirect:' + href) } }
    }).default;
    const expected = kind === 'guest' ? /redirect:\/login/ : kind === 'missing' ? /redirect:\/profile\/complete/ : kind === 'error' ? /could not be loaded/ : /redirect:\/u\/owner/;
    await assert.rejects(page(), expected);
    assert.equal(reads, kind === 'guest' ? 0 : 1);
  }
  console.log('PASS canonical profile redirects, narrow owner lookup and own-profile active tab.');
})().catch(error => { console.error(error); process.exitCode = 1 });
