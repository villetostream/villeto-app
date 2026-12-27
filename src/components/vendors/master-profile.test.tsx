import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ networkCache: false }));
vi.mock('next/navigation', () => ({ useParams: () => ({vendorId:'vendor'}), useRouter: () => ({push:vi.fn()}), useSearchParams: () => new URLSearchParams('from=master') }));
vi.mock('next/dynamic', () => ({default:()=>()=>null}));
vi.mock('@/components/permissions/permission-protected-routes', () => ({default:(component:unknown)=>component}));
vi.mock('@/features/auth/use-authorization-policies', () => ({useAuthorizationPolicies:()=>({vendors:{}})}));
vi.mock('@/stores/auth-stores', () => ({useAuthStore:(selector:(s:unknown)=>unknown)=>selector({can:()=>true})}));
vi.mock('@/features/entity-workspace/store', () => ({useEntityWorkspaceStore:(selector:(s:unknown)=>unknown)=>selector({selection:'entity'}),workspaceQueryKey:(key:unknown)=>key}));
vi.mock('@/stores/useHeaderBackStore', () => ({useHeaderBackStore:()=>({setBackHandler:vi.fn(),clearBackHandler:vi.fn()})}));
vi.mock('@/components/vendors/ConnectToEntityDialog', () => ({ConnectToEntityDialog:()=>null}));
vi.mock('@/components/vendors/DeactivateVendorOrgDialog', () => ({DeactivateVendorOrgDialog:()=>null}));
vi.mock('@/components/vendors/RejectedVendorActionDialog', () => ({RejectedVendorActionDialog:()=>null}));
vi.mock('@/queries/vendors/vendor-network', async (original) => {
 const actual=await original<Record<string,unknown>>();
 const term={paymentTermId:'term',name:'Net 45 canonical',days:45,status:'approved',revision:1};
 const master={vendorId:'vendor',legalName:'Review supplier',status:'Active',lifecycleStatus:'active',onboardingStatus:'completed',approvalStatus:'approved',paymentTerms:term,legalEntities:[]};
 return {...actual,
  useVendorNetworkDetail:()=>({data:state.networkCache?{data:{...master,paymentTerms:{...term,name:'Stale Net 90',days:90}}}:undefined,isLoading:false}),
  useMasterVendorDetail:()=>({data:{data:master},isLoading:false}),
  useVendorSitesV2:()=>({data:[],isLoading:false}),
  useVendorDocumentsV2:()=>({data:{data:[],meta:{}},isLoading:false}),
  useVendorEntityRelationships:()=>({data:[],isLoading:false}),
  useVendorReview:()=>({isPending:false}),useApproveEntityRelationshipV2:()=>({isPending:false}),useVendorStatusUpdate:()=>({isPending:false}),
  useCompanyPaymentTermsList:(_params:unknown,enabled:boolean)=>{expect(enabled).toBe(false);return {data:[]}},
  useVendorPaymentTerms:(id:unknown)=>{expect(id).toBeNull();return {data:undefined}},
 };
});
import Page from '@/app/(dashboard)/vendors/[vendorId]/page';
describe('master profile uses its canonical payment terms',()=>{
 it.each([false,true])('shows master terms even with cached entity data=%s and no queue match', (cached)=>{
  state.networkCache=cached;
  const html=renderToStaticMarkup(<Page/>);
  expect(html).toContain('Net 45 canonical');
  expect(html).toContain('45 days');
  expect(html).not.toContain('Stale Net 90');
 });
});
