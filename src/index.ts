import React, { ReactNode } from 'react';
import { parseDocument } from 'htmlparser2';
import { Node } from 'domhandler';
import { decode } from 'html-entities';
import mapAttribute from './mapAttribute';
import { HtmrOptions, HTMLTags } from './types';

export default function htmrServer(
  html: string,
  options: Partial<HtmrOptions> = {}
) {
  if (typeof html !== 'string') {
    throw new TypeError('Expected HTML string');
  }

  const doc = parseDocument(html.trim(), {});
  // A lone root doesn't need a key. A generic key like "0" can collide with
  // other keys in the same tree, e.g. next/head dedupes children by key.
  const single = doc.childNodes.length === 1;
  const nodes = doc.childNodes.map((node, index) =>
    toReactNode(node, single ? undefined : index.toString(), options)
  );
  return nodes.length === 1 ? nodes[0] : nodes;
}

type HTMLNode = {
  type: 'tag' | 'style' | 'script';
  name: HTMLTags;
  attribs: {
    [key: string]: any;
  };
  children: Array<Node>;
};

type TextNode = {
  type: 'text';
  data: string;
  parent?: HTMLNode;
};

const VOID_ELEMENTS = [
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
];

const TABLE_ELEMENTS = ['table', 'tbody', 'thead', 'tfoot', 'tr'];

function toReactNode(
  childNode: Node,
  key: string | undefined,
  options: Partial<HtmrOptions>
): ReactNode {
  const transform = options.transform || {};
  const preserveAttributes = options.preserveAttributes || [];
  const dangerouslySetChildren = options.dangerouslySetChildren || ['style'];
  const defaultTransform = transform._;
  switch (childNode.type) {
    case 'script':
    case 'style':
    case 'tag': {
      const node: HTMLNode = childNode as any;
      const { name, attribs } = node;

      // decode all attribute value
      Object.keys(attribs).forEach((key) => {
        attribs[key] = decode(attribs[key]);
      });

      const props: any = Object.assign(
        {},
        mapAttribute(name, attribs, preserveAttributes, getPropInfo),
        key === undefined ? {} : { key }
      );

      const customElement = transform[name];

      // if the tags children should be set dangerously
      if (dangerouslySetChildren.indexOf(name) > -1) {
        // Tag can have empty children
        if (node.children.length > 0) {
          props.dangerouslySetInnerHTML = { __html: getInnerHTML(node).trim() };
        }

        return customElement
          ? React.createElement(customElement as any, props, null)
          : defaultTransform
          ? defaultTransform(name, props, null)
          : React.createElement(name, props, null);
      }

      const childNodes = node.children
        .map((node, index) => toReactNode(node, index.toString(), options))
        .filter(Boolean);

      // self closing component doesn't have children
      const children = childNodes.length === 0 ? null : childNodes;

      if (customElement) {
        return React.createElement(customElement as any, props, children);
      }

      if (defaultTransform) {
        return defaultTransform(name, props, children);
      }

      return React.createElement(name, props, children);
    }
    case 'text': {
      const node: TextNode = childNode as any;
      let str = node.data;

      if (node.parent && TABLE_ELEMENTS.indexOf(node.parent.name) > -1) {
        str = str.trim();
        if (str === '') {
          return null;
        }
      }

      str = decode(str);
      return defaultTransform ? defaultTransform(str) : str;
    }
  }
}

// same output as `innerHTML` in browser
// https://html.spec.whatwg.org/multipage/parsing.html#serialising-html-fragments
function getInnerHTML(node: HTMLNode): string {
  return node.children
    .map((childNode) => {
      switch (childNode.type) {
        case 'script':
        case 'style':
        case 'tag': {
          const child: HTMLNode = childNode as any;
          const attributes = Object.keys(child.attribs)
            .map(
              (attr) => ` ${attr}="${escapeHTML(child.attribs[attr], true)}"`
            )
            .join('');
          const openTag = `<${child.name}${attributes}>`;
          return VOID_ELEMENTS.indexOf(child.name) > -1
            ? openTag
            : `${openTag}${getInnerHTML(child)}</${child.name}>`;
        }
        case 'text': {
          const { data }: TextNode = childNode as any;
          // preserve encoding on style & script tag
          return node.name === 'style' || node.name === 'script'
            ? data
            : escapeHTML(data);
        }
        case 'comment':
          return `<!--${(childNode as any).data}-->`;
        default:
          return '';
      }
    })
    .join('');
}

function escapeHTML(str: string, isAttribute?: boolean) {
  str = str.replace(/&/g, '&amp;').replace(/\u00a0/g, '&nbsp;');
  return isAttribute
    ? str.replace(/"/g, '&quot;')
    : str.replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function getPropInfo(_originalTag: HTMLTags, attributeName: string) {
  const propName = attrs[attributeName] || attributeName;
  return {
    name: propName,
    isBoolean: BOOLEAN_ATTRIBUTES.includes(propName),
  };
}

type AttributeMap = Record<string, string>;
const attrs: AttributeMap = {
  for: 'htmlFor',
  class: 'className',
  acceptcharset: 'acceptCharset',
  accesskey: 'accessKey',
  allowfullscreen: 'allowFullScreen',
  autocomplete: 'autoComplete',
  autofocus: 'autoFocus',
  autoplay: 'autoPlay',
  cellpadding: 'cellPadding',
  cellspacing: 'cellSpacing',
  charset: 'charSet',
  classid: 'classID',
  classname: 'className',
  colspan: 'colSpan',
  contenteditable: 'contentEditable',
  contextmenu: 'contextMenu',
  crossorigin: 'crossOrigin',
  datetime: 'dateTime',
  enctype: 'encType',
  formaction: 'formAction',
  formenctype: 'formEncType',
  formmethod: 'formMethod',
  formnovalidate: 'formNoValidate',
  formtarget: 'formTarget',
  frameborder: 'frameBorder',
  hreflang: 'hrefLang',
  htmlfor: 'htmlFor',
  httpequiv: 'httpEquiv',
  inputmode: 'inputMode',
  itemscope: 'itemScope',
  itemprop: 'itemProp',
  itemtype: 'itemType',
  keyparams: 'keyParams',
  keytype: 'keyType',
  marginheight: 'marginHeight',
  marginwidth: 'marginWidth',
  maxlength: 'maxLength',
  mediagroup: 'mediaGroup',
  minlength: 'minLength',
  novalidate: 'noValidate',
  radiogroup: 'radioGroup',
  readonly: 'readOnly',
  rowspan: 'rowSpan',
  spellcheck: 'spellCheck',
  srcdoc: 'srcDoc',
  srclang: 'srcLang',
  srcset: 'srcSet',
  tabindex: 'tabIndex',
  usemap: 'useMap',
  viewbox: 'viewBox',
};

const BOOLEAN_ATTRIBUTES = [
  // https://github.com/facebook/react/blob/cae635054e17a6f107a39d328649137b83f25972/packages/react-dom/src/shared/DOMProperty.js#L319
  'allowFullScreen',
  'async',
  // Note: there is a special case that prevents it from being written to the DOM
  // on the client side because the browsers are inconsistent. Instead we call focus().
  'autoFocus',
  'autoPlay',
  'controls',
  'default',
  'defer',
  'disabled',
  'disablePictureInPicture',
  'disableRemotePlayback',
  'formNoValidate',
  'hidden',
  'loop',
  'noModule',
  'noValidate',
  'open',
  'playsInline',
  'readOnly',
  'required',
  'reversed',
  'scoped',
  'seamless',
  // https://github.com/facebook/react/blob/cae635054e17a6f107a39d328649137b83f25972/packages/react-dom/src/shared/DOMProperty.js#L355
  // boolean attributes that are also DOM properties
  'checked',
  'multiple',
  'muted',
  'selected',
  // Microdata
  'itemScope',
];
