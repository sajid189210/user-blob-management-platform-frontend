import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Store } from '@ngrx/store';
import { Header } from '../../partials/header/header';
import { Footer } from '../../partials/footer/footer';
import { PostCard } from '../post-card/post-card';
import { PostService } from '../../../core/service/post.service';
import { IPost } from '../../../core/interface/post.interface';
import { getHttpErrorMessage } from '../../../core/interceptors/http-error-message';

@Component({
  selector: 'app-liked',
  imports: [RouterModule, Header, Footer, PostCard],
  templateUrl: './liked.html',
  styleUrl: './liked.scss',
})
export class Liked implements OnInit {
  private readonly _postService = inject(PostService);
  private readonly _store = inject(Store<{ auth: { user: { id: string; name: string; email: string } | null } }>);

  protected posts = signal<IPost[]>([]);
  protected likedIds = signal<Set<string>>(new Set());
  protected loading = signal(true);
  protected loadError = signal('');
  protected currentUserId = '';

  async ngOnInit(): Promise<void> {
    this._store.select(state => state.auth.user).subscribe(user => {
      if (user) this.currentUserId = user.id;
    });
    await this.fetchLiked();
  }

  protected isLiked(postId: string): boolean {
    return this.likedIds().has(postId);
  }

  protected async fetchLiked(): Promise<void> {
    this.loadError.set('');
    try {
      const res = await firstValueFrom(this._postService.getLikedPosts());
      const items = res?.data || [];
      this.posts.set(items);
      this.likedIds.set(new Set(items.map(p => p.id)));
    } catch (error: unknown) {
      this.posts.set([]);
      this.loadError.set(getHttpErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected async retryLoad(): Promise<void> {
    this.loading.set(true);
    await this.fetchLiked();
  }

  protected async onToggleLike(postId: string): Promise<void> {
    try {
      const res = await firstValueFrom(this._postService.toggleLike(postId));
      const data = res?.data;
      if (data) {
        const updatedLiked = new Set(data.likedIds);
        this.likedIds.set(updatedLiked);
        this.posts.update(list => list.filter(p => updatedLiked.has(p.id)));
      }
    } catch {
      return;
    }
  }
}
