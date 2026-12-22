// Grid column width from the md breakpoint up, for widths MUI Grid's twelfths cannot express.
export const mdColumnWidth = (width: string) => ({ flexBasis: { md: width }, maxWidth: { md: width } })
