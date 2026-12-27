import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SupplierMasterChoice } from './SupplierMasterChoice';
const base = { choice:'master-a', selected:{vendorId:'master-a',legalName:'Supplier A'}, loading:false, unavailable:false, candidates:[], onChange:()=>undefined };
describe('restored supplier master choices',()=>{
 it('shows the canonical saved master even without a candidate list',()=>{
  const html=renderToStaticMarkup(<SupplierMasterChoice {...base}/>);
  expect(html).toContain('Supplier A');expect(html).toContain('master-a');expect(html).toContain('Clear master choice');
 });
 it('shows a restored distinct-business decision',()=>{
  expect(renderToStaticMarkup(<SupplierMasterChoice {...base} choice="distinct" selected={undefined}/>)).toContain('Confirmed as a distinct business');
 });
 it('requires clearing an unavailable master rather than choosing another identity automatically',()=>{
  const html=renderToStaticMarkup(<SupplierMasterChoice {...base} selected={undefined} unavailable/>);
  expect(html).toContain('role="alert"');expect(html).toContain('Clear this choice before continuing');
 });
 it('does not display a previous master after the identity decision has been cleared',()=>{
  expect(renderToStaticMarkup(<SupplierMasterChoice {...base} choice="" selected={undefined}/>)).toBe('');
 });
});
