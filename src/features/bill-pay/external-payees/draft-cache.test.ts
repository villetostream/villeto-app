import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const state=vi.hoisted(()=>({client:null as unknown,patch:vi.fn()}));
vi.mock('@/hooks/useAxios',()=>({useAxios:()=>state}));
vi.mock('@tanstack/react-query',async(original)=>({...await original<Record<string,unknown>>(),useMutation:(options:unknown)=>options,useQueryClient:()=>state.client}));
vi.mock('@/features/entity-workspace/store',()=>({workspaceQueryKey:(key:unknown[])=>['workspace','actor',...key]}));
import {useUpdateExternalPayeeDraft} from './queries';
type Mutation={onSuccess:(saved:unknown,vars:{draftId:string;legalEntityId:string;skipInvalidate?:boolean})=>Promise<void>};
describe('saved external supplier draft cache',()=>{
 let client:QueryClient;
 const key=['workspace','actor','bill-pay','external-payees','draft','entity','draft'];
 beforeEach(()=>{client=new QueryClient();state.client=client});
 it.each([false,true])('replaces the old decision with the exact saved response even when skipInvalidate=%s',async(skipInvalidate)=>{
  client.setQueryData(key,{data:{vendorId:'old-master',name:'old name'}});
  const saved={draftId:'draft',legalEntityId:'entity',data:{vendorId:null,createDistinctVendor:false,name:'new name'}};
  const mutation=useUpdateExternalPayeeDraft() as unknown as Mutation;
  await mutation.onSuccess(saved,{draftId:'draft',legalEntityId:'entity',skipInvalidate});
  expect(client.getQueryData(key)).toEqual(saved);
  client.clear();
 });
 it('cancels a stale in-flight read before writing the saved decision',async()=>{
  let finish:(value:unknown)=>void=()=>undefined;
  const pending=client.fetchQuery({queryKey:key,queryFn:()=>new Promise(resolve=>{finish=resolve})}).catch(()=>undefined);
  const saved={data:{vendorId:'selected-master'}};
  await (useUpdateExternalPayeeDraft() as unknown as Mutation).onSuccess(saved,{draftId:'draft',legalEntityId:'entity'});
  finish({data:{vendorId:'old-master'}});await pending;
  expect(client.getQueryData(key)).toEqual(saved);
  client.clear();
 });
});
