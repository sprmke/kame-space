import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

import {
  TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS,
  TEMPLATE_PLACEHOLDER_TOKEN_PATTERN,
  isKnownTemplatePlaceholderToken,
} from '@/features/dashboard/bookings/lib/templatePlaceholderTokens';

export const TemplatePlaceholderHighlight = Extension.create({
  name: 'templatePlaceholderHighlight',

  addOptions() {
    return {
      validKeys: undefined as ReadonlySet<string> | undefined,
    };
  },

  addProseMirrorPlugins() {
    const validKeys = this.options.validKeys;
    return [
      new Plugin({
        key: new PluginKey('templatePlaceholderHighlight'),
        props: {
          decorations: (state) => {
            const decorations: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (!node.isText || !node.text) return;
              const text = node.text;
              TEMPLATE_PLACEHOLDER_TOKEN_PATTERN.lastIndex = 0;
              let match: RegExpExecArray | null;
              while ((match = TEMPLATE_PLACEHOLDER_TOKEN_PATTERN.exec(text)) !== null) {
                const token = match[0];
                if (!isKnownTemplatePlaceholderToken(token, validKeys)) continue;
                const from = pos + match.index;
                const to = from + token.length;
                decorations.push(
                  Decoration.inline(from, to, {
                    class: TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS,
                  })
                );
              }
            });
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});
