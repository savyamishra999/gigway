// Verify the actual header tree for logged-in, public and isolated routes.
const assert = require('node:assert/strict');
const React = require('react');
const { moduleAt, walk, def } = require('./test-makkhan-pass2.cjs');

function navbar(pathname, { signedIn = true, scope = 'site', open = false } = {}) {
  const hooks = { ...React, useState: value => [value === false ? open : value, () => {}], useEffect() {} };
  const loaded = moduleAt('components/layout/ModernNavbar.tsx', {
    react: hooks, 'next/image': def('img'), 'next/link': def('a'),
    '@/components/ui/media-image': { MediaImage: 'img' },
    '@/components/onboarding/SwitchRole': def('role-switcher'),
    '@/components/marketplace/MarketplaceMode': def('mode-filter'),
    'lucide-react': { BriefcaseBusiness: 'work-icon', Home: 'home-icon', Package: 'order-icon', UserRound: 'profile-icon' },
    'next/navigation': { usePathname: () => pathname },
    '@/lib/auth/return-to': moduleAt('lib/auth/return-to.ts', {}, { URL, URLSearchParams }),
    '@/lib/auth/isolated-screen': moduleAt('lib/auth/isolated-screen.ts', {}),
    '@/lib/async': {}, '@/lib/supabase/client': {},
    '@/components/layout/AuthUiProvider': { useAuthUi: () => ({ user: signedIn ? { id: 'qa' } : null, profile: null }) },
  });
  return loaded.default({ scope, workspaceHref: '/dashboard/job-seeker' });
}

for (const [route, scope] of [['/work', 'site'], ['/network', 'site'], ['/dashboard/job-seeker', 'workspace'], ['/tools/pitch', 'tools']]) {
  const tree = navbar(route, { scope, open: true });
  const nav = walk(tree, n => n.props?.['aria-label'] === 'Main navigation')[0];
  assert.deepEqual(walk(nav, n => n.props?.href).map(n => n.props.href), ['/dashboard/job-seeker', '/work', '/orders']);
  assert.equal(walk(tree, n => n.type === 'role-switcher').length, 1);
  assert.equal(walk(tree, n => n.props?.href === '/dashboard/wallet').length, 1);
  const menu = walk(tree, n => n.props?.id === 'account-menu')[0];
  assert.match(nav.props.className, /hidden.*md:flex/);
  assert.equal(walk(menu, n => n.type === 'role-switcher').length, 1);
  assert.equal(walk(tree, n => n.type === 'mode-filter').length, 0);
  const mobile = walk(tree, n => n.props?.['aria-label'] === 'Mobile navigation')[0];
  assert.deepEqual(walk(mobile, n => n.props?.href).map(n => n.props.href), ['/dashboard/job-seeker', '/work', '/orders', '/profile']);
  assert.deepEqual(walk(menu, n => n.props?.href).map(n => n.props.href), [
    '/dashboard/wallet', '/profile', '/workplaces', '/profile/gigcard', '/tools/verification', '/saved', '/settings',
  ]);
  assert.equal(walk(menu, n => n.type === 'button' && n.props.children === 'Log out').length, 1);
}
const guest = navbar('/', { signedIn: false, scope: 'landing' });
assert.deepEqual(walk(guest, n => n.props?.href).map(n => n.props.href), ['/', '/work', '/login', '/login?mode=join']);
for (const route of ['/', '/login', '/signup', '/onboarding/profile', '/dashboard', '/dashboard/wallet', '/tools/pitch', '/admin']) {
  assert.equal(navbar(route), null, route);
}
assert.equal(walk(navbar('/login', { scope: 'auth', signedIn: false }), n => n.props?.href).length, 2);
console.log('PASS signed-in navigation, avatar tools, guest navigation and route isolation.');

(async () => {
  const entry = moduleAt("lib/onboarding/entry.ts", { "./roles": moduleAt("lib/onboarding/roles.ts", {}) });
  const activation = moduleAt("lib/onboarding/activation.ts", { "@/lib/onboarding/entry": entry }, { URL });
  const returnTo = moduleAt("lib/auth/return-to.ts", {}, { URL, URLSearchParams });
  for (const [next, destination, expected, intent] of [
    [undefined, '/dashboard/gig-partner', '/dashboard/gig-partner'],
    ['/home?mode=local', '/dashboard/job-seeker', '/dashboard/job-seeker'],
    ['/dashboard', '/dashboard/employer', '/dashboard/employer'],
    ['/tools/pitch', '/dashboard/freelancer', '/tools/pitch'],
    ['/jobs/12345678-1234-1234-1234-123456789abc?apply=1', '/onboarding/profile', '/jobs/12345678-1234-1234-1234-123456789abc?apply=1', 'employer'],
    [undefined, '/onboarding/profile', '/dashboard', '//outside.example'],
    [undefined, '/onboarding/setup/employer', '/dashboard?intent=employer', 'employer'],
    [undefined, '/onboarding/profile', '/dashboard?intent=freelancer', 'freelancer'],
    [undefined, '/dashboard/intern', '/dashboard/intern', 'employer'],
  ]) {
    const postLogin = moduleAt('app/auth/post-login/page.tsx', {
      'next/navigation': { redirect(href) { throw Error('redirect:' + href) } },
      'next/server': { after() {} },
      '@/lib/onboarding/server': { readSetup: async () => ({}), setupDestination: () => destination },
      '@/lib/auth/server': { getViewer: async () => ({ id: 'qa', email: 'nav-fixture@example.invalid' }) },
      '@/lib/auth/return-to': returnTo,
      '@/lib/onboarding/entry': entry,
      '@/lib/onboarding/activation': activation,
      '@/lib/onboarding/activation-server': { recordActivation: async () => true },
    }, { process: { env: {} } }).default;
    await assert.rejects(postLogin({ searchParams: Promise.resolve({ next, intent }) }), e => e.message === 'redirect:' + expected);
  }
  console.log('PASS active-role post-login destination, onboarding and explicit return links.');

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
    const expected = kind === 'guest' ? /redirect:\/login/ : kind === 'missing' ? /redirect:\/profile\/edit/ : kind === 'error' ? /could not be loaded/ : /redirect:\/u\/owner/;
    await assert.rejects(page(), expected);
    assert.equal(reads, kind === 'guest' ? 0 : 1);
  }
  console.log('PASS canonical profile redirects, and narrow owner lookup.');
})().catch(error => { console.error(error); process.exitCode = 1 });
