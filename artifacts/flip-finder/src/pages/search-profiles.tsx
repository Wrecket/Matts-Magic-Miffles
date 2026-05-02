import { useListSearchProfiles, useCreateSearchProfile, useDeleteSearchProfile, getListSearchProfilesQueryKey } from "@workspace/api-client-react";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Loader2, Plus, Trash2, Search as SearchIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/format";

export default function SearchProfiles() {
  const { data: profiles, isLoading } = useListSearchProfiles();
  const createProfile = useCreateSearchProfile();
  const deleteProfile = useDeleteSearchProfile();
  const queryClient = useQueryClient();

  const [newName, setNewName] = useState("");
  const [newLocation, setNewLocation] = useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newLocation) return;
    
    createProfile.mutate(
      { data: { name: newName, location: newLocation } },
      {
        onSuccess: () => {
          setNewName("");
          setNewLocation("");
          queryClient.invalidateQueries({ queryKey: getListSearchProfilesQueryKey() });
        }
      }
    );
  };

  const handleDelete = (id: number) => {
    deleteProfile.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListSearchProfilesQueryKey() });
        }
      }
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[50vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h1 className="text-3xl font-mono font-bold tracking-tight">Search Profiles</h1>
        <p className="text-muted-foreground mt-2">Saved criteria for your regular property hunts.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Create Profile</CardTitle>
          <CardDescription>Add a new search area and criteria.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="flex flex-col sm:flex-row items-end gap-4">
            <div className="grid gap-2 flex-1 w-full">
              <Label>Profile Name</Label>
              <Input value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g. Manchester 3+ Beds" required />
            </div>
            <div className="grid gap-2 flex-1 w-full">
              <Label>Location</Label>
              <Input value={newLocation} onChange={e => setNewLocation(e.target.value)} placeholder="e.g. Manchester" required />
            </div>
            <Button type="submit" disabled={createProfile.isPending} className="w-full sm:w-auto">
              <Plus className="w-4 h-4 mr-2" />
              Save Profile
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {profiles?.map(profile => (
          <Card key={profile.id} className="group">
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <div className="space-y-1">
                <CardTitle className="text-lg">{profile.name}</CardTitle>
                <CardDescription className="flex items-center gap-1">
                  <SearchIcon className="w-3 h-3" />
                  {profile.location}
                </CardDescription>
              </div>
              <Button 
                variant="ghost" 
                size="icon" 
                className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive -mt-2 -mr-2"
                onClick={() => handleDelete(profile.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent>
              <div className="mt-4 space-y-2 text-sm text-muted-foreground">
                <div className="flex justify-between">
                  <span>Price Range</span>
                  <span className="font-mono text-foreground">
                    {profile.min_price || profile.max_price ? 
                      `${profile.min_price ? formatCurrency(profile.min_price) : '£0'} - ${profile.max_price ? formatCurrency(profile.max_price) : 'Any'}` 
                      : 'Any'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Beds</span>
                  <span className="text-foreground">
                    {profile.min_beds || profile.max_beds ? 
                      `${profile.min_beds || 0} - ${profile.max_beds || 'Any'}` 
                      : 'Any'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Land Requirement</span>
                  <span className="text-foreground">
                    {profile.has_land === true ? 'Must have land' : profile.has_land === false ? 'No land' : 'Any'}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
        {(!profiles || profiles.length === 0) && (
          <div className="col-span-full py-12 text-center text-muted-foreground">
            No search profiles created yet.
          </div>
        )}
      </div>
    </div>
  );
}
