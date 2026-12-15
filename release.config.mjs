/**
 * semantic-release, run by .github/workflows/release.yml on every push to main. It reads the Conventional Commit titles since the last tag,
 * picks the next version, writes CHANGELOG.md, stamps the version into the packages and the Helm chart, commits that, tags it vX.Y.Z and
 * makes the GitHub release. The whole project shares one version: the API, the web app and graph-core ship together.
 *
 * It isn't a dependency of the repository (it needs a newer Node than the app); the workflow runs it with npx at pinned versions.
 */
export default {
  branches: ['main'],
  tagFormat: 'v${version}',
  plugins: [
    [
      '@semantic-release/commit-analyzer',
      {
        preset: 'conventionalcommits',
        releaseRules: [
          // Below 1.0, a breaking change raises the minor version, as semver allows for 0.x. Remove this rule to release 1.0.0.
          { breaking: true, release: 'minor' },
        ],
      },
    ],
    ['@semantic-release/release-notes-generator', { preset: 'conventionalcommits' }],
    ['@semantic-release/changelog', { changelogTitle: '# Changelog' }],
    './scripts/release-version.mjs',
    [
      '@semantic-release/git',
      {
        assets: ['CHANGELOG.md', 'package.json', 'apps/*/package.json', 'packages/*/package.json', 'deploy/helm/purratrix/Chart.yaml'],
        message: 'chore(release): ${nextRelease.version} [skip ci]\n\n${nextRelease.notes}',
      },
    ],
    // No comments or labels on the pull requests and issues a release includes.
    ['@semantic-release/github', { successComment: false, failComment: false, releasedLabels: false }],
  ],
}
