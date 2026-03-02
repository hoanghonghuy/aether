import type { Root } from "mdast"
import type { Plugin } from "unified"

declare module "remark-mark" {
  const plugin: Plugin<[], Root>
  export default plugin
}

declare module "remark-gemoji" {
  const plugin: Plugin<[], Root>
  export default plugin
}
