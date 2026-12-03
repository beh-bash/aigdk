import { createRequire } from 'node:module';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IconsManifest } from 'react-icons';
import type { CatalogIcon, IconCatalogPage } from '../src/contracts.ts';

const require = createRequire(import.meta.url);
const packs = new Map(IconsManifest.map((pack) => [pack.id, pack]));
const icons = new Map<string, Record<string, ComponentType<{ size: number }>>>();
const pageSize = 36;

function packIcons(pack: string) {
  let entries = icons.get(pack);
  if (!entries) {
    entries = require('react-icons/' + pack) as Record<string, ComponentType<{ size: number }>>;
    icons.set(pack, entries);
  }
  return entries;
}

function describe(pack: typeof IconsManifest[number], name: string): CatalogIcon {
  const title = name.slice(pack.id.replace(/\d+$/, '').length)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2');
  return { pack: pack.id, name, title, library: pack.name, source: pack.projectUrl, license: pack.license,
    licenseUrl: pack.licenseUrl, needsCredit: /^CC BY/i.test(pack.license) };
}

export function searchIcons(query: string, packId: string, page: number): IconCatalogPage {
  const matchingPacks = packId ? IconsManifest.filter(({ id }) => id === packId) : IconsManifest;
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const entries = matchingPacks.flatMap((pack) => Object.keys(packIcons(pack.id)).flatMap((name) => {
    const icon = describe(pack, name);
    const title = icon.title.toLowerCase();
    const combined = title + ' ' + name.toLowerCase() + ' ' + pack.name.toLowerCase();
    if (!words.every((word) => combined.includes(word))) return [];
    return [{ icon, rank: title === words.join(' ') ? 0 : words.every((word) => title.split(' ').includes(word)) ? 1 : 2 }];
  }));
  entries.sort((a, b) => a.rank - b.rank || a.icon.title.localeCompare(b.icon.title));
  const start = page * pageSize;
  return { packs: IconsManifest.map(({ id, name }) => ({ id, name })),
    icons: entries.slice(start, start + pageSize).map(({ icon }) => icon), hasMore: entries.length > start + pageSize };
}

export function catalogIcon(packId: string, name: string) {
  const pack = packs.get(packId);
  if (!pack) return undefined;
  const entries = packIcons(packId);
  if (!Object.hasOwn(entries, name) || typeof entries[name] !== 'function') return undefined;
  const Component = entries[name];
  return { ...describe(pack, name), svg: renderToStaticMarkup(createElement(Component, { size: 24 })) };
}
