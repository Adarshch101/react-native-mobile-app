export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      products: Table<
        {
          id: string;
          name: string;
          category: string;
          price: number;
          badge: string | null;
          image: string;
          images: string[];
          description: string;
          materials: string;
          colors: string[];
          maker: string | null;
          origin: string | null;
          care: string | null;
          dimensions: string | null;
          impact_claim: string | null;
          impact_evidence_url: string | null;
          delivery_summary: string | null;
          returns_summary: string | null;
          stock_quantity: number | null;
          active: boolean;
          created_at: string;
        },
        {
          id: string;
          name: string;
          category: string;
          price: number;
          badge?: string | null;
          image: string;
          images?: string[];
          description: string;
          materials: string;
          colors?: string[];
          maker?: string | null;
          origin?: string | null;
          care?: string | null;
          dimensions?: string | null;
          impact_claim?: string | null;
          impact_evidence_url?: string | null;
          delivery_summary?: string | null;
          returns_summary?: string | null;
          stock_quantity?: number | null;
          active?: boolean;
          created_at?: string;
        }
      >;
      profiles: Table<
        {
          id: string;
          full_name: string | null;
          phone: string | null;
          street: string | null;
          city: string | null;
          region: string | null;
          postal_code: string | null;
          updated_at: string;
        },
        {
          id: string;
          full_name?: string | null;
          phone?: string | null;
          street?: string | null;
          city?: string | null;
          region?: string | null;
          postal_code?: string | null;
          updated_at?: string;
        }
      >;
      orders: Table<
        {
          id: string;
          user_id: string;
          status: 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
          subtotal: number;
          discount_amount: number;
          points_redeemed: number;
          shipping_amount: number;
          tax_amount: number;
          promo_code: string | null;
          promo_discount_amount: number;
          carrier_name: string | null;
          tracking_number: string | null;
          tracking_url: string | null;
          shipping_address: Json;
          created_at: string;
          delivered_at: string | null;
        },
        {
          id?: string;
          user_id?: string;
          status?: 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
          subtotal?: number;
          discount_amount?: number;
          points_redeemed?: number;
          shipping_amount?: number;
          tax_amount?: number;
          promo_code?: string | null;
          promo_discount_amount?: number;
          carrier_name?: string | null;
          tracking_number?: string | null;
          tracking_url?: string | null;
          shipping_address: Json;
          created_at?: string;
          delivered_at?: string | null;
        }
      >;
      order_items: Table<
        {
          id: string;
          order_id: string;
          product_id: string;
          product_name: string;
          product_color: string | null;
          unit_price: number;
          quantity: number;
        },
        {
          id?: string;
          order_id: string;
          product_id: string;
          product_name: string;
          product_color?: string | null;
          unit_price: number;
          quantity: number;
        }
      >;
      product_variants: Table<
        {
          product_id: string;
          color: string;
          stock_quantity: number | null;
          image_url: string | null;
          active: boolean;
          updated_at: string;
        },
        {
          product_id: string;
          color: string;
          stock_quantity?: number | null;
          image_url?: string | null;
          active?: boolean;
          updated_at?: string;
        }
      >;
      order_status_events: Table<
        {
          id: string;
          order_id: string;
          status: 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
          note: string | null;
          created_at: string;
        },
        {
          id?: string;
          order_id: string;
          status: 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
          note?: string | null;
          created_at?: string;
        }
      >;
      promo_codes: Table<
        {
          code: string;
          discount_type: 'percent' | 'fixed';
          discount_value: number;
          min_subtotal: number;
          max_uses: number | null;
          uses_count: number;
          expires_at: string | null;
          active: boolean;
          created_at: string;
        },
        {
          code: string;
          discount_type: 'percent' | 'fixed';
          discount_value: number;
          min_subtotal?: number;
          max_uses?: number | null;
          uses_count?: number;
          expires_at?: string | null;
          active?: boolean;
          created_at?: string;
        }
      >;
      user_notifications: Table<
        {
          id: string;
          user_id: string;
          title: string;
          body: string;
          kind: 'order' | 'promo' | 'alert' | 'loyalty' | 'system';
          related_path: string | null;
          read_at: string | null;
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          title: string;
          body: string;
          kind?: 'order' | 'promo' | 'alert' | 'loyalty' | 'system';
          related_path?: string | null;
          read_at?: string | null;
          created_at?: string;
        }
      >;
      user_addresses: Table<
        {
          id: string;
          user_id: string;
          label: string;
          full_name: string;
          email: string;
          phone: string;
          street: string;
          city: string;
          region: string;
          postal_code: string;
          is_default: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id?: string;
          label?: string;
          full_name: string;
          email: string;
          phone: string;
          street: string;
          city: string;
          region: string;
          postal_code: string;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        }
      >;
      user_cart_items: Table<
        {
          user_id: string;
          product_id: string;
          color: string;
          quantity: number;
          updated_at: string;
        },
        {
          user_id?: string;
          product_id: string;
          color: string;
          quantity: number;
          updated_at?: string;
        }
      >;
      user_wishlist: Table<
        { user_id: string; product_id: string; created_at: string },
        { user_id?: string; product_id: string; created_at?: string }
      >;
      store_settings: Table<
        {
          singleton: boolean;
          min_delivery_business_days: number | null;
          max_delivery_business_days: number | null;
          updated_at: string;
        },
        {
          singleton?: boolean;
          min_delivery_business_days?: number | null;
          max_delivery_business_days?: number | null;
          updated_at?: string;
        }
      >;
      order_requests: Table<
        {
          id: string;
          order_id: string;
          user_id: string;
          request_type: 'cancellation' | 'return';
          reason: string;
          status: 'pending' | 'approved' | 'rejected';
          admin_note: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          order_id: string;
          user_id?: string;
          request_type: 'cancellation' | 'return';
          reason: string;
          status?: 'pending' | 'approved' | 'rejected';
          admin_note?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      loyalty_accounts: Table<
        {
          user_id: string;
          referral_code: string;
          referred_by: string | null;
          created_at: string;
        },
        {
          user_id?: string;
          referral_code: string;
          referred_by?: string | null;
          created_at?: string;
        }
      >;
      loyalty_points_ledger: Table<
        {
          id: string;
          user_id: string;
          order_id: string;
          transaction_type: 'order_earned' | 'referral_inviter' | 'referral_new_customer' | 'redemption' | 'redemption_refund';
          points_delta: number;
          created_at: string;
        },
        {
          id?: string;
          user_id?: string;
          order_id: string;
          transaction_type: 'order_earned' | 'referral_inviter' | 'referral_new_customer' | 'redemption' | 'redemption_refund';
          points_delta: number;
          created_at?: string;
        }
      >;
      reviews: Table<
        {
          id: string;
          user_id: string;
          product_id: string;
          rating: number;
          comment: string;
          author_name: string;
          photos: string[];
          helpful_count: number;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id?: string;
          product_id: string;
          rating: number;
          comment: string;
          author_name?: string;
          photos?: string[];
          helpful_count?: number;
          created_at?: string;
          updated_at?: string;
        }
      >;
      review_helpful_votes: Table<
        {
          review_id: string;
          user_id: string;
          created_at: string;
        },
        {
          review_id: string;
          user_id?: string;
          created_at?: string;
        }
      >;
      product_alerts: Table<
        {
          id: string;
          user_id: string;
          product_id: string;
          price_below: number | null;
          watch_for_restock: boolean;
          last_notified_at: string | null;
          created_at: string;
        },
        {
          id?: string;
          user_id?: string;
          product_id: string;
          price_below?: number | null;
          watch_for_restock?: boolean;
          last_notified_at?: string | null;
          created_at?: string;
        }
      >;
      push_tokens: Table<
        {
          id: string;
          user_id: string;
          expo_push_token: string;
          platform: 'ios' | 'android';
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id?: string;
          expo_push_token: string;
          platform: 'ios' | 'android';
          created_at?: string;
          updated_at?: string;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      search_products: {
        Args: {
          p_query: string;
          p_category: string | null;
          p_max_price: number | null;
          p_only_in_stock: boolean;
          p_min_rating: number | null;
          p_sort: string;
          p_offset: number;
          p_limit: number;
        };
        Returns: {
          id: string;
          name: string;
          category: string;
          price: number;
          badge: string | null;
          image: string;
          images: string[];
          description: string;
          materials: string;
          colors: string[];
          maker: string | null;
          origin: string | null;
          care: string | null;
          dimensions: string | null;
          impact_claim: string | null;
          impact_evidence_url: string | null;
          delivery_summary: string | null;
          returns_summary: string | null;
          stock_quantity: number | null;
          active: boolean;
          created_at: string;
          average_rating: number;
          review_count: number;
        }[];
      };
      list_product_categories: {
        Args: Record<string, never>;
        Returns: string[];
      };
      list_purchased_product_ids: {
        Args: Record<string, never>;
        Returns: string[];
      };
      toggle_review_helpful: {
        Args: { p_review_id: string };
        Returns: { voted: boolean; helpful_count: number }[];
      };
      validate_promo_code: {
        Args: { p_code: string; p_subtotal: number };
        Returns: { code: string; discount_type: string; discount_value: number; discount_amount: number }[];
      };
      place_order: {
        Args: { p_items: Json; p_shipping_address: Json; p_points_to_redeem: number; p_promo_code?: string | null };
        Returns: string;
      };
      get_loyalty_summary: {
        Args: Record<string, never>;
        Returns: {
          points_balance: number;
          referral_code: string;
          referral_applied: boolean;
          points_per_dollar: number;
          points_per_dollar_off: number;
          max_redemption_percent: number;
          referral_bonus_points: number;
          return_window_days: number;
        }[];
      };
      apply_referral_code: {
        Args: { p_referral_code: string };
        Returns: undefined;
      };
      merge_shopping_data: {
        Args: { p_cart: Json; p_wishlist: string[] };
        Returns: Json;
      };
      save_shopping_data: {
        Args: { p_cart: Json; p_wishlist: string[] };
        Returns: undefined;
      };
      request_order_change: {
        Args: { p_order_id: string; p_request_type: string; p_reason: string };
        Returns: string;
      };
      review_order_request: {
        Args: { p_request_id: string; p_decision: string; p_admin_note?: string | null };
        Returns: undefined;
      };
      save_user_address: {
        Args: {
          p_address_id: string | null;
          p_label: string;
          p_address: Json;
          p_is_default: boolean;
        };
        Returns: string;
      };
      delete_user_address: {
        Args: { p_address_id: string };
        Returns: undefined;
      };
      set_variant_inventory: {
        Args: { p_product_id: string; p_variants: Json };
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
