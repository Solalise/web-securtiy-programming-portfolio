import { Fragment } from "react";

// A deliberately small text format: headings, ordered lists, paragraphs and fenced code.
// HTML, link syntax and image syntax are always literal text; no HTML parser is involved.
export default function PostBody({ body }: { body: string }) {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    if (/^```/.test(line)) {
      const language = line.slice(3).trim().slice(0, 30);
      const code: string[] = []; i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) code.push(lines[i++]);
      if (i < lines.length) i++;
      blocks.push(<figure key={i} className="my-6 min-w-0"><figcaption className="text-xs text-slate-500">{language || "코드"}</figcaption><pre className="mt-2 overflow-x-auto rounded-xl bg-slate-900 p-5 text-sm leading-7 text-slate-100"><code>{code.join("\n")}</code></pre></figure>);
    } else if (/^#{1,3} /.test(line)) {
      blocks.push(<h2 key={i} className="mb-4 mt-8 text-xl font-bold text-slate-950">{line.replace(/^#{1,3} /, "")}</h2>); i++;
    } else if (/^\d+\. /.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\. /.test(lines[i])) items.push(lines[i++].replace(/^\d+\. /, ""));
      blocks.push(<ol key={i} className="my-5 list-decimal space-y-3 pl-6">{items.map((item, n) => <li key={n}>{item}</li>)}</ol>);
    } else if (!line.trim()) i++;
    else {
      const paragraph: string[] = [line]; i++;
      while (i < lines.length && lines[i].trim() && !/^(?:```|#{1,3} |\d+\. )/.test(lines[i])) paragraph.push(lines[i++]);
      blocks.push(<p key={i} className="my-4 whitespace-pre-wrap break-words leading-8">{paragraph.join("\n")}</p>);
    }
  }
  return <div className="min-w-0 text-sm leading-7 text-slate-600 sm:text-base">{blocks.map((block, i) => <Fragment key={i}>{block}</Fragment>)}</div>;
}
