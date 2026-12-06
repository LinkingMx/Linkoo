import { Fragment, type ReactNode } from 'react';

export function rich(text: string, slots: Record<string, ReactNode> = {}) {
  return text.split(/(<b>.*?<\/b>|\{\w+\})/).map((part, index) => {
    const bold = /^<b>(.*)<\/b>$/.exec(part);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    const slot = /^\{(\w+)\}$/.exec(part);
    const name = slot?.[1];
    if (name && name in slots) return <Fragment key={index}>{slots[name]}</Fragment>;
    return part;
  });
}
