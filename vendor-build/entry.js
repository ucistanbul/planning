import { Editor, Node, Extension, InputRule, mergeAttributes, getSchema, createDocument } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import Collaboration from '@tiptap/extension-collaboration';
import * as Y from 'yjs';
import { prosemirrorToYXmlFragment, ySyncPluginKey } from '@tiptap/y-tiptap';
import * as chronoModule from 'chrono-node';
window.chrono = chronoModule;
window.TiptapCore = { Editor, StarterKit, TableKit, Node, Extension, InputRule, mergeAttributes, getSchema, createDocument, Collaboration, Y, prosemirrorToYXmlFragment, ySyncPluginKey };
