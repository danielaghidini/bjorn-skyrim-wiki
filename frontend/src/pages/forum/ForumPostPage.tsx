import React, { useState, useEffect } from "react";
import {
	Typography,
	Box,
	Paper,
	Stack,
	Button,
	TextField,
	Divider,
	Avatar,
	Chip,
	CircularProgress,
	Alert,
	Dialog,
	DialogTitle,
	DialogContent,
	DialogActions,
	MenuItem,
} from "@mui/material";
import {
	ThumbsUp,
	MessageSquare,
	Send,
	ArrowLeft,
	Calendar,
	User,
	Trash2,
	Pencil,
} from "lucide-react";
import { useParams, useNavigate } from "react-router-dom";
import type { Post } from "../../types/forum";
import { forumService } from "../../data/forumService";
import { useAuthStore } from "../../store/authStore";
import ForumComment from "./ForumComment";
import { isBugReport, FORUM_CATEGORIES, BUG_REPORT_CATEGORIES } from "../../data/forumCategories";

const categories = [...FORUM_CATEGORIES, ...BUG_REPORT_CATEGORIES].sort();

const ForumPostPage: React.FC = () => {
	const { id } = useParams<{ id: string }>();
	const navigate = useNavigate();
	const [post, setPost] = useState<Post | null>(null);
	const [newComment, setNewComment] = useState("");
	const token = useAuthStore((state) => state.token);
	const isAdmin = useAuthStore((state) => state.user?.role === "ADMIN");
	const [moveError, setMoveError] = useState("");
	const [isMoving, setIsMoving] = useState(false);
	const [categoryEditPostId, setCategoryEditPostId] = useState<string | null>(null);
	const [categoryDraft, setCategoryDraft] = useState("");
	const [categoryError, setCategoryError] = useState("");
	const [isSavingCategory, setIsSavingCategory] = useState(false);
	const isReport = post ? isBugReport(post.category) : false;
	const listPath = isReport ? "/bug-reports" : "/forum";

	const handleSaveCategory = async () => {
		if (!post || isSavingCategory || !categories.includes(categoryDraft)) return;
		const postId = post.id;
		const category = categoryDraft;
		setIsSavingCategory(true);
		setCategoryError("");
		try {
			await forumService.updateCategory(postId, category);
			setPost((current) => current?.id === postId ? { ...current, category } : current);
			setCategoryEditPostId(null);
		} catch {
			setCategoryError("Couldn't save the category. Please try again.");
		} finally {
			setIsSavingCategory(false);
		}
	};

	const handleMove = async () => {
		if (!post || isMoving) return;
		const category = isReport ? "General Discussion" : "Technical Issues";
		setIsMoving(true);
		setMoveError("");
		try {
			await forumService.updateCategory(post.id, category);
			setPost({ ...post, category });
		} catch {
			setMoveError("Couldn't move this post. Please try again.");
		} finally {
			setIsMoving(false);
		}
	};

	const [isLoading, setIsLoading] = useState(true);

	useEffect(() => {
		let active = true;
		if (id) {
			const fetchPost = async () => {
				setIsLoading(true);
				try {
					const foundPost = await forumService.getPostById(id);
					if (active) setPost(foundPost || null);
				} catch (error) {
					console.error("Failed to fetch post", error);
				} finally {
					if (active) setIsLoading(false);
				}
			};
			fetchPost();
		}
		return () => { active = false; };
	}, [id, token]);

	const handleAddComment = async () => {
		if (!newComment.trim() || !post || !id) return;

		try {
			await forumService.addComment(id, newComment);

			const updatedPost = await forumService.getPostById(id);
			if (updatedPost) {
				setPost(updatedPost);
			}
			setNewComment("");
		} catch (error: unknown) {
			console.error("Failed to add comment:", error);
			const err = error as { response?: { status?: number } };
			if (err.response && err.response.status === 401) {
				navigate("/login", {
					state: {
						message: "You must be logged in to add a comment.",
					},
				});
			} else {
				alert("Failed to add comment. Please try again later.");
			}
		}
	};

	const handleLike = async () => {
		if (!post || !id) return;
		try {
			await forumService.toggleLike(id);
			// Verify: fetch updated post or optimistically increment
			const updatedPost = await forumService.getPostById(id);
			if (updatedPost) setPost(updatedPost);
		} catch (error: unknown) {
			console.error("Failed to like post", error);
			const err = error as { response?: { status?: number } };
			if (err.response && err.response.status === 401) {
				navigate("/login", {
					state: {
						message: "You must be logged in to like a post.",
					},
				});
			}
		}
	};

	const handleDelete = async () => {
		if (!post || !id) return;
		if (window.confirm("Are you sure you want to delete this post?")) {
			try {
				await forumService.deletePost(id);
				navigate(listPath);
			} catch (error) {
				console.error("Failed to delete post", error);
				alert("Failed to delete post");
			}
		}
	};

	if (isLoading) {
		return (
			<Box sx={{ py: 8, display: "flex", justifyContent: "center" }}>
				<CircularProgress />
			</Box>
		);
	}

	if (!post) {
		return (
			<Box sx={{ py: 8, textAlign: "center" }}>
				<Typography variant="h5" color="text.secondary">
					Post not found
				</Typography>
				<Button
					startIcon={<ArrowLeft />}
					onClick={() => navigate("/forum")}
					sx={{ mt: 2 }}
				>
					Back to Tavern
				</Button>
			</Box>
		);
	}

	return (
		<Box sx={{ py: { xs: 4, md: 8 } }}>
			{/* Keep bug reports out of search results (hoisted to <head> by React 19) */}
			{isReport && <meta name="robots" content="noindex" />}
			<Button
				startIcon={<ArrowLeft />}
				onClick={() => navigate(listPath)}
				sx={{ mb: 4, color: "text.secondary" }}
			>
				{isReport ? "Back to Bug Reports" : "Back to Tavern"}
			</Button>
			{isAdmin && <Button onClick={handleMove} disabled={isMoving} variant="outlined" sx={{ mb: 4, ml: 2 }}>
				{isMoving ? "Moving..." : isReport ? "Move to Forum" : "Move to Bug Reports"}
			</Button>}
			{moveError && <Alert severity="error" sx={{ mb: 2 }}>{moveError}</Alert>}
			{isAdmin && <Dialog open={categoryEditPostId === post.id} fullWidth maxWidth="xs"
				onClose={() => { if (!isSavingCategory) setCategoryEditPostId(null); }}
				aria-labelledby="edit-category-title">
				<DialogTitle id="edit-category-title">Change category</DialogTitle>
				<DialogContent>
					<TextField select fullWidth label="Category" value={categoryDraft}
						onChange={(event) => setCategoryDraft(event.target.value)}
						disabled={isSavingCategory} sx={{ mt: 1 }}>
						{categories.map((category) => <MenuItem key={category} value={category}>{category}</MenuItem>)}
					</TextField>
					<Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
						Bug Reports and Technical Issues appear in the bug reports area.
						Other categories appear in the community forum.
					</Typography>
					{categoryError && <Alert severity="error" sx={{ mt: 2 }}>{categoryError}</Alert>}
				</DialogContent>
				<DialogActions>
					<Button onClick={() => setCategoryEditPostId(null)} disabled={isSavingCategory}>Cancel</Button>
					<Button variant="contained" onClick={handleSaveCategory}
						disabled={isSavingCategory || categoryDraft === post.category || !categories.includes(categoryDraft)}>
						{isSavingCategory ? "Saving..." : "Save"}
					</Button>
				</DialogActions>
			</Dialog>}

			<Paper
				sx={{
					p: { xs: 3, md: 5 },
					bgcolor: "rgba(21, 25, 33, 0.8)",
					border: "1px solid rgba(79, 195, 247, 0.1)",
					borderRadius: 2,
				}}
			>
				{/* Header */}
				<Box sx={{ mb: 4 }}>
					<Chip
						label={post.category}
						icon={isAdmin ? <Pencil size={14} /> : undefined}
						aria-label={isAdmin ? `Edit category: ${post.category}` : undefined}
						onClick={isAdmin ? () => {
							setCategoryDraft(post.category);
							setCategoryError("");
							setCategoryEditPostId(post.id);
						} : undefined}
						color={
							post.category === "Suggestion"
								? "primary"
								: "secondary"
						}
						size="small"
						sx={{ mb: 2, borderRadius: 1 }}
					/>
					<Typography
						variant="h3"
						sx={{
							color: "#ffffff",
							fontFamily: "Alan Sans",
							mb: 2,
						}}
					>
						{post.title}
					</Typography>
					<Stack
						direction="row"
						spacing={3}
						alignItems="center"
						sx={{ color: "text.secondary", fontSize: "0.9rem" }}
					>
						<Box
							sx={{
								display: "flex",
								alignItems: "center",
								gap: 1,
							}}
						>
							<User size={16} />
							<Typography variant="body2">
								{post.author}
							</Typography>
						</Box>
						<Box
							sx={{
								display: "flex",
								alignItems: "center",
								gap: 1,
							}}
						>
							<Calendar size={16} />
							<Typography variant="body2">{post.date}</Typography>
						</Box>
					</Stack>

					{/* Author Actions */}
					{post.isAuthor && (
						<Button
							color="error"
							startIcon={<Trash2 size={18} />}
							onClick={handleDelete}
							sx={{ mt: 2 }}
						>
							Delete Post
						</Button>
					)}
				</Box>

				<Divider
					sx={{ mb: 4, borderColor: "rgba(255,255,255,0.05)" }}
				/>

				{/* Content */}
				<Typography
					variant="body1"
					sx={{
						color: "#e0e0e0",
						lineHeight: 1.8,
						fontSize: "1.1rem",
						mb: 6,
						whiteSpace: "pre-wrap",
					}}
				>
					{post.content}
				</Typography>

				{/* Actions */}
				<Stack direction="row" spacing={3} sx={{ mb: 6 }}>
					<Button
						startIcon={
							<ThumbsUp
								size={20}
								fill={post.isLiked ? "currentColor" : "none"}
							/>
						}
						sx={{
							color: post.isLiked
								? "primary.main"
								: "text.secondary",
							transition: "all 0.2s",
							transform: post.isLiked
								? "scale(1.05)"
								: "scale(1)",
						}}
						onClick={handleLike}
					>
						{post.likes} Likes
					</Button>
					<Button
						startIcon={<MessageSquare size={20} />}
						sx={{ color: "text.secondary" }}
					>
						{post.comments.length} Comments
					</Button>
				</Stack>

				{/* Comments Section */}
				<Box sx={{ bgcolor: "rgba(0,0,0,0.2)", p: 3, borderRadius: 2 }}>
					<Typography variant="h6" sx={{ mb: 3, color: "#fff" }}>
						Discussion
					</Typography>

					{/* New Comment */}
					<Box sx={{ display: "flex", gap: 2, mb: 4 }}>
						<Avatar sx={{ bgcolor: "primary.dark" }}>Y</Avatar>
						<Box sx={{ flexGrow: 1 }}>
							<TextField
								fullWidth
								multiline
								rows={2}
								placeholder="Add to the conversation..."
								variant="outlined"
								value={newComment}
								onChange={(e) => setNewComment(e.target.value)}
								sx={{
									mb: 1,
									bgcolor: "rgba(255,255,255,0.05)",
								}}
							/>
							<Box
								sx={{
									display: "flex",
									justifyContent: "flex-end",
								}}
							>
								<Button
									variant="contained"
									size="small"
									endIcon={<Send size={16} />}
									onClick={handleAddComment}
									disabled={!newComment.trim()}
								>
									Reply
								</Button>
							</Box>
						</Box>
					</Box>

					{/* List */}
					<Stack spacing={3}>
						{post.comments.map((comment) => (
							<ForumComment
								key={comment.id}
								comment={comment}
								canEdit={!!token && !!comment.isAuthor}
								onUpdate={(updated) => setPost((current) => current ? {
									...current,
									comments: current.comments.map((item) => item.id === updated.id ? updated : item),
								} : current)}
							/>
						))}
					</Stack>
				</Box>
			</Paper>
		</Box>
	);
};

export default ForumPostPage;
