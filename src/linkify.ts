//@ts-ignore
import { linkify } from 'react-linkify';

// Links inside comments: d/123, u/name, c/456 and #hashtag, on top of the
// urls that react-linkify finds by itself.
for (const item of [
  {
    prefix: 'd/',
    regex: /[a-zA-Z0-9_]+/,
    normalize: (match: any) => (match.url = '/' + match.url),
  },
  {
    prefix: 'u/',
    // Every character a username can have. A dot at the end is taken as the
    // end of a sentence, as in "thanks u/alice."
    regex: /[\w.@+-]*[\w@+-]/,
    normalize: (match: any) => (match.url = '/' + match.url),
  },
  {
    prefix: 'c/',
    regex: /[a-zA-Z0-9_]+/,
    normalize: (match: any) => (match.url = '/' + match.url),
  },
  {
    prefix: '#',
    regex: /[a-zA-Z_][a-zA-Z0-9_-]+/,
    normalize: (match: any) =>
      (match.url = '/h/' + match.url.slice(1) + '/top'),
  },
]) {
  linkify.add(item.prefix, {
    validate: (text: string, pos: number) => {
      const tail = text.slice(pos);
      if (item.regex.test(tail)) {
        const match = tail.match(item.regex);
        if (match) {
          return match[0].length;
        }
      }
      return 0;
    },
    normalize: item.normalize,
  });
}

// linkify-it only starts a d/, u/, c/ or # link at the start of the text or
// after whitespace or punctuation, so in "#one#two" it finds "#one" only.
// Searching again from the end of every link also finds the ones that are
// glued to the link before them, which is how this worked with linkify-it 2.
const findAll = linkify.match.bind(linkify);
linkify.match = (text: string) => {
  const result = [];
  let offset = 0;
  for (;;) {
    const first = (findAll(text.slice(offset)) || [])[0];
    if (!first) {
      break;
    }
    first.index += offset;
    first.lastIndex += offset;
    result.push(first);
    offset = first.lastIndex;
  }
  return result.length ? result : null;
};

export { linkify };
