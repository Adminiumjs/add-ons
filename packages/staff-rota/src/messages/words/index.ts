import { said as arEG } from './ar-EG.ts';
import { said as csCZ } from './cs-CZ.ts';
import { said as daDK } from './da-DK.ts';
import { said as deDE } from './de-DE.ts';
import { said as enUS } from './en-US.ts';
import { said as frFR } from './fr-FR.ts';
import type { Said } from './shape.ts';
import { said as zhCN } from './zh-CN.ts';
import { said as zhTW } from './zh-TW.ts';

export type { Mail, Said } from './shape.ts';
export const IN_EVERY_LANGUAGE: Readonly<Record<string, Said>> = { 'en-US': enUS, 'de-DE': deDE, 'fr-FR': frFR, 'cs-CZ': csCZ, 'da-DK': daDK, 'ar-EG': arEG, 'zh-CN': zhCN, 'zh-TW': zhTW };
