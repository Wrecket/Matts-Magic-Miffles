import { useListKeywords, useUpdateKeyword, getListKeywordsQueryKey, useCreateKeyword, useDeleteKeyword } from "@workspace/api-client-react";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";

export default function Keywords() {
  const { data: keywords, isLoading } = useListKeywords();
  const updateKeyword = useUpdateKeyword();
  const createKeyword = useCreateKeyword();
  const deleteKeyword = useDeleteKeyword();
  const queryClient = useQueryClient();

  const [newLabel, setNewLabel] = useState("");
  const [newTerm, setNewTerm] = useState("");
  const [newCategory, setNewCategory] = useState("custom");

  const categories = ["condition", "opportunity", "seller", "planning", "custom"];

  const handleToggle = (id: number, enabled: boolean) => {
    updateKeyword.mutate(
      { id, data: { enabled } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListKeywordsQueryKey() });
        }
      }
    );
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel || !newTerm) return;
    
    createKeyword.mutate(
      { data: { label: newLabel, term: newTerm, category: newCategory as any, enabled: true } },
      {
        onSuccess: () => {
          setNewLabel("");
          setNewTerm("");
          setNewCategory("custom");
          queryClient.invalidateQueries({ queryKey: getListKeywordsQueryKey() });
        }
      }
    );
  };

  const handleDelete = (id: number) => {
    deleteKeyword.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListKeywordsQueryKey() });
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

  const groupedKeywords = categories.reduce((acc, cat) => {
    acc[cat] = keywords?.filter(k => k.category === cat) || [];
    return acc;
  }, {} as Record<string, any[]>);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h1 className="text-3xl font-mono font-bold tracking-tight">Keyword Manager</h1>
        <p className="text-muted-foreground mt-2">Manage terms used to auto-tag properties.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add Keyword</CardTitle>
          <CardDescription>Create a new term to watch for in property descriptions.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="flex flex-col sm:flex-row items-end gap-4">
            <div className="grid gap-2 flex-1 w-full">
              <Label>Label</Label>
              <Input value={newLabel} onChange={e => setNewLabel(e.target.value)} placeholder="e.g. Needs Work" required />
            </div>
            <div className="grid gap-2 flex-1 w-full">
              <Label>Search Term</Label>
              <Input value={newTerm} onChange={e => setNewTerm(e.target.value)} placeholder="e.g. modernization required" required />
            </div>
            <div className="grid gap-2 flex-1 w-full">
              <Label>Category</Label>
              <Select value={newCategory} onValueChange={setNewCategory}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categories.map(c => (
                    <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" disabled={createKeyword.isPending} className="w-full sm:w-auto">
              <Plus className="w-4 h-4 mr-2" />
              Add
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {categories.map(category => {
          const catKeywords = groupedKeywords[category];
          if (!catKeywords.length) return null;

          return (
            <Card key={category}>
              <CardHeader className="pb-3">
                <CardTitle className="capitalize text-lg">{category}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {catKeywords.map(keyword => (
                  <div key={keyword.id} className="flex items-center justify-between gap-4 p-3 rounded-md bg-secondary/50 border border-transparent hover:border-border transition-colors">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm truncate">{keyword.label}</p>
                      <p className="text-xs text-muted-foreground truncate font-mono mt-0.5">"{keyword.term}"</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Switch 
                        checked={keyword.enabled} 
                        onCheckedChange={(checked) => handleToggle(keyword.id, checked)}
                      />
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(keyword.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
