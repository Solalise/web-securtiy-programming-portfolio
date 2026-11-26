export type DevLog = {
  id: string;
  bookmarked?: boolean;
  interactions?: { likes: number; comments: number; liked: boolean; views: number };
  title: string;
  summary: string;
  content: {
    problem?: string;
    cause?: string;
    solution?: string[];
    learned?: string;
  };
  tags: string[];
  createdAt: string;
};

export type BlogPost = DevLog & {
  slug: string;
  body: string;
  category: string;
  image: string;
  status: "draft" | "published";
  updatedAt: string;
  publishedAt?: string;
};
