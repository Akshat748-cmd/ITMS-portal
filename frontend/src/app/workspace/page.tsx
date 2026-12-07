"use client";
import dynamic from "next/dynamic";
import { useLive } from "@/lib/live";
const loading=()=> <div className="workspace-loading glass" role="status"><div className="workspace-loading-orbit"/><h1>Preparing your workspace</h1><p>Connecting the tools and records for your role.</p></div>;
const OperatorHome=dynamic(()=>import("@/components/workspaces/OperatorHome"),{loading});
const DepotHome=dynamic(()=>import("@/components/workspaces/DepotHome"),{loading});
const PlannerHome=dynamic(()=>import("@/components/workspaces/PlannerHome"),{loading});
const CommuterHome=dynamic(()=>import("@/components/workspaces/CommuterHome"),{loading});
export default function WorkspacePage(){
 const {role}=useLive();
 if(role==='depot')return <DepotHome/>;
 if(role==='planner')return <PlannerHome/>;
 if(role==='commuter')return <CommuterHome/>;
 return <OperatorHome/>;
}
