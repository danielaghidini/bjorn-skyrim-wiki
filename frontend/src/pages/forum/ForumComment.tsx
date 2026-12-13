import { useState } from "react";
import { Alert, Avatar, Box, Button, Stack, TextField, Typography } from "@mui/material";
import { Pencil } from "lucide-react";
import axios from "axios";
import type { Comment } from "../../types/forum";
import { forumService } from "../../data/forumService";

interface Props {
	comment: Comment;
	canEdit: boolean;
	onUpdate: (comment: Comment) => void;
}

export default function ForumComment({ comment, canEdit, onUpdate }: Props) {
	const [isEditing, setIsEditing] = useState(false);
	const [draft, setDraft] = useState(comment.text);
	const [isSaving, setIsSaving] = useState(false);
	const [error, setError] = useState("");

	const startEditing = () => {
		setDraft(comment.text);
		setError("");
		setIsEditing(true);
	};

	const save = async () => {
		if (!canEdit || !draft.trim() || isSaving) return;
		setIsSaving(true);
		setError("");
		try {
			const updated = await forumService.updateComment(comment.id, draft.trim());
			onUpdate(updated);
			setIsEditing(false);
		} catch (error: unknown) {
			const status = axios.isAxiosError(error) ? error.response?.status : undefined;
			setError(
				status === 401 || status === 403
					? "Your session may have expired. Please sign in again to edit your reply."
					: "Couldn't save your reply. Your changes are still here. Please try again.",
			);
		} finally {
			setIsSaving(false);
		}
	};

	return (
		<Box sx={{ display: "flex", gap: 2 }}>
			<Avatar sx={{ width: 32, height: 32, bgcolor: "rgba(255,255,255,0.1)", fontSize: "0.8rem" }}>
				{comment.author[0]}
			</Avatar>
			<Box sx={{ flex: 1, minWidth: 0 }}>
				<Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5, flexWrap: "wrap" }}>
					<Typography variant="subtitle2" sx={{ color: "primary.light", fontWeight: "bold" }}>
						{comment.author}
					</Typography>
					<Typography variant="caption" sx={{ color: "text.secondary" }}>
						{comment.date}
					</Typography>
					{canEdit && !isEditing && (
						<Button size="small" startIcon={<Pencil size={14} />} onClick={startEditing}>
							Edit
						</Button>
					)}
				</Stack>
				{canEdit && isEditing ? (
					<Stack spacing={1}>
						<TextField
							label="Edit your reply"
							value={draft}
							onChange={(event) => setDraft(event.target.value)}
							multiline
							minRows={3}
							fullWidth
							autoFocus
							disabled={isSaving}
						/>
						{error && <Alert severity="error">{error}</Alert>}
						<Stack direction="row" spacing={1} justifyContent="flex-end">
							<Button onClick={() => setIsEditing(false)} disabled={isSaving}>Cancel</Button>
							<Button variant="contained" onClick={save} disabled={isSaving || !draft.trim() || draft.trim() === comment.text.trim()}>
								{isSaving ? "Saving..." : "Save"}
							</Button>
						</Stack>
					</Stack>
				) : (
					<Typography variant="body2" sx={{ color: "#e0e0e0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
						{comment.text}
					</Typography>
				)}
			</Box>
		</Box>
	);
}
