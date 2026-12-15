/**
 * A local semantic-release plugin: writes the release's version into every package.json and into the Helm chart, whose appVersion names the
 * images the chart pulls by default. release.config.mjs lists it before @semantic-release/git, which commits what it changed.
 *
 * @module
 */

import { globSync, readFileSync, writeFileSync } from 'node:fs'

const CHART = 'deploy/helm/purratrix/Chart.yaml'

/** Rewrites one line of the chart, failing loudly if it isn't there, so a reworded Chart.yaml can't be released with a stale version. */
function setChartLine(text, key, value) {
  const line = new RegExp(`^${key}:.*$`, 'm')
  if (!line.test(text)) throw new Error(`${CHART} has no ${key} line`)
  return text.replace(line, `${key}: ${value}`)
}

/** Stamps nextRelease.version into the packages and the chart. */
export function prepare(_config, { nextRelease, logger, cwd }) {
  const { version } = nextRelease
  for (const file of ['package.json', ...globSync('{apps,packages}/*/package.json', { cwd })]) {
    const path = `${cwd}/${file}`
    const pkg = JSON.parse(readFileSync(path, 'utf8'))
    pkg.version = version
    writeFileSync(path, `${JSON.stringify(pkg, null, 2)}\n`)
    logger.log('Set %s to %s', file, version)
  }
  let chart = readFileSync(`${cwd}/${CHART}`, 'utf8')
  chart = setChartLine(chart, 'version', version)
  chart = setChartLine(chart, 'appVersion', `"${version}"`)
  writeFileSync(`${cwd}/${CHART}`, chart)
  logger.log('Set %s version and appVersion to %s', CHART, version)
}
