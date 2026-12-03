import nspell from "nspell";
import ruAff from "../../node_modules/dictionary-ru/index.aff?url&no-inline";
import ruDic from "../../node_modules/dictionary-ru/index.dic?url&no-inline";
import enAff from "../../node_modules/dictionary-en/index.aff?url&no-inline";
import enDic from "../../node_modules/dictionary-en/index.dic?url&no-inline";
import { dictionaryIssues } from "./dictionaryCheck";

const urls = { ru: [ruAff, ruDic], en: [enAff, enDic] };
const dictionaries = new Map();

function load(lang) {
  if (!dictionaries.has(lang)) {
    const loading = Promise.all(urls[lang].map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Dictionary unavailable");
      return response.text();
    })).then(([aff, dic]) => nspell({ aff, dic }));
    dictionaries.set(lang, loading);
    loading.catch(() => dictionaries.delete(lang));
  }
  return dictionaries.get(lang);
}

self.onmessage = async ({ data: { id, lang, text, rules } }) => {
  try {
    const dictionary = await load(lang);
    self.postMessage({ id, items: dictionaryIssues(text, lang, dictionary, rules) });
  } catch {
    self.postMessage({ id, failed: true });
  }
};
