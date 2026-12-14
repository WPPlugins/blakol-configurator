<?php
/**
 * The "Configurator FORMs" metabox on the product editor.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Admin;
use Blakol\Configurator\Database\Repository\AssignmentRepository;
use Blakol\Configurator\Database\Repository\FormRepository;
use Blakol\Configurator\Domain\Assignment;
use Blakol\Configurator\Helpers\Assets;
use Blakol\Configurator\Helpers\FormPriority;
use WP_Post;
defined( 'ABSPATH' ) || exit;
final class ProductMetaBox {
	public const META_BOX_ID = 'blakol-cfw-forms';
	public const FIELD_NAME = 'blakol_cfw_assigned_forms';
	private const NONCE_ACTION = 'blakol_cfw_save_product_metabox';
	private const NONCE_FIELD  = 'blakol_cfw_product_metabox_nonce';
	public const SCRIPT_HANDLE = 'blakol-cfw-admin-product-metabox';
	public const BOOT_GLOBAL = 'blakolCfwProductMetabox';
	private AssignmentRepository $assignments;
	private FormRepository $forms;
	private string $plugin_file;
	public function __construct(
		AssignmentRepository $assignments,
		FormRepository $forms,
		string $plugin_file
	) {
		$this->assignments = $assignments;
		$this->forms       = $forms;
		$this->plugin_file = $plugin_file;
	}
	public function register(): void {
		add_action( 'add_meta_boxes_product', [ $this, 'add_meta_box' ] );
		add_action( 'save_post_product', [ $this, 'save' ], 10, 1 );
		add_action( 'admin_enqueue_scripts', [ $this, 'enqueue_assets' ] );
	}
	public function add_meta_box(): void {
		add_meta_box(
			self::META_BOX_ID,
			__( 'Configurator FORMs', 'blakol-configurator' ),
			[ $this, 'render' ],
			'product',
			'side',
			'default'
		);
	}
	public function render( WP_Post $post ): void {
		$product_id = (int) $post->ID;
		$assigned   = $this->assigned_forms_payload( $product_id );
		wp_nonce_field( self::NONCE_ACTION, self::NONCE_FIELD );
		printf(
			'<div id="blakol-cfw-product-metabox-root" data-product-id="%d"></div>',
			esc_attr( (string) $product_id )
		);
		printf(
			'<input type="hidden" name="%s" id="blakol-cfw-assigned-forms" value="%s" />',
			esc_attr( self::FIELD_NAME ),
			esc_attr( (string) wp_json_encode( wp_list_pluck( $assigned, 'id' ) ) )
		);
	}
	public function enqueue_assets( $hook_suffix ): void {
		if ( 'post.php' !== $hook_suffix && 'post-new.php' !== $hook_suffix ) {
			return;
		}
		$screen = get_current_screen();
		if ( null === $screen || 'product' !== $screen->post_type ) {
			return;
		}
		wp_enqueue_script(
			self::SCRIPT_HANDLE,
			Assets::built_url( $this->plugin_file, 'assets/admin/build/product-metabox', 'js' ),
			Assets::deps( $this->plugin_file, 'assets/admin/build/product-metabox' ),
			null, // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- the version is in the file name (Helpers\Assets).
			true
		);
		wp_set_script_translations(
			self::SCRIPT_HANDLE,
			'blakol-configurator',
			plugin_dir_path( $this->plugin_file ) . 'languages'
		);
		wp_enqueue_style( 'wp-components' );
		$product  = get_post();
		$post_id  = $product instanceof WP_Post ? (int) $product->ID : 0;
		$assigned = $this->assigned_forms_payload( $post_id );
		$payload = [
			'productId'      => $post_id,
			'assigned'       => $assigned,
			'fieldName'      => self::FIELD_NAME,
			'restUrl'        => esc_url_raw( rest_url( 'blakol-cfw/v1/' ) ),
			'restNonce'      => wp_create_nonce( 'wp_rest' ),
			'builderBaseUrl' => esc_url_raw( admin_url( 'admin.php?page=' . BuilderPage::PAGE_SLUG ) ),
			'resolution'     => $this->resolution_payload( $post_id ),
		];
		$encoded = wp_json_encode( $payload );
		if ( false === $encoded ) {
			$encoded = '{}';
		}
		wp_add_inline_script(
			self::SCRIPT_HANDLE,
			sprintf( 'window.%s = %s;', self::BOOT_GLOBAL, $encoded ),
			'before'
		);
	}
	public function save( int $post_id ): void {
		if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
			return;
		}
		if ( wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) ) {
			return;
		}
		if ( 'product' !== get_post_type( $post_id ) ) {
			return;
		}
		if ( ! isset( $_POST[ self::NONCE_FIELD ] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST[ self::NONCE_FIELD ] ) ), self::NONCE_ACTION ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}
		$raw          = isset( $_POST[ self::FIELD_NAME ] ) ? sanitize_text_field( wp_unslash( $_POST[ self::FIELD_NAME ] ) ) : '';
		$posted_ids   = self::parse_form_ids( $raw );
		$existing     = $this->assignments->direct_assignments_for_product( $post_id );
		$existing_map = [];
		foreach ( $existing as $assignment ) {
			$existing_map[ $assignment->form_id() ] = $assignment;
		}
		foreach ( $posted_ids as $form_id ) {
			if ( isset( $existing_map[ $form_id ] ) ) {
				continue;
			}
			$form = $this->forms->find( $form_id );
			if ( null === $form ) {
				continue;
			}
			$this->assignments->assign(
				$form_id,
				Assignment::OBJECT_PRODUCT,
				$post_id,
				FormPriority::default_for_new( $form )
			);
		}
		foreach ( $existing_map as $form_id => $assignment ) {
			if ( in_array( $form_id, $posted_ids, true ) ) {
				continue;
			}
			$id = $assignment->id();
			if ( null !== $id ) {
				$this->assignments->unassign( $id );
			}
		}
		$this->sync_active_hint( $post_id );
	}
	private function sync_active_hint( int $product_id ): void {
		$remaining = $this->assignments->direct_assignments_for_product( $product_id );
		if ( ! empty( $remaining ) ) {
			update_post_meta( $product_id, '_blakol_cfw_active', '1' );
			return;
		}
		delete_post_meta( $product_id, '_blakol_cfw_active' );
	}
	private static function parse_form_ids( string $raw ): array {
		if ( '' === $raw ) {
			return [];
		}
		$decoded = json_decode( $raw, true );
		if ( ! is_array( $decoded ) ) {
			return [];
		}
		$ids = [];
		foreach ( $decoded as $value ) {
			$id = absint( $value );
			if ( $id > 0 ) {
				$ids[ $id ] = $id;
			}
		}
		return array_values( $ids );
	}
	private function assigned_forms_payload( int $product_id ): array {
		if ( $product_id <= 0 ) {
			return [];
		}
		$payload = [];
		foreach ( $this->assignments->direct_assignments_for_product( $product_id ) as $assignment ) {
			$form = $this->forms->find( $assignment->form_id() );
			if ( null === $form ) {
				continue;
			}
			$payload[] = [
				'id'     => (int) $form->id(),
				'name'   => $form->name(),
				'status' => $form->status(),
			];
		}
		return $payload;
	}
	private function resolution_payload( int $product_id ): array {
		if ( $product_id <= 0 ) {
			return [];
		}
		$payload = [];
		foreach ( $this->assignments->resolution_for_product( $product_id ) as $entry ) {
			$form_id = (int) $entry['form_id'];
			$form    = $this->forms->find( $form_id );
			$payload[] = [
				'formId'      => $form_id,
				'formName'    => null !== $form
					? $form->name()
					/* translators: %d: FORM id */
					: sprintf( __( 'FORM #%d', 'blakol-configurator' ), $form_id ),
				'objectType'  => (string) $entry['object_type'],
				'objectLabel' => self::match_label(
					(string) $entry['object_type'],
					$entry['object_id']
				),
				'priority'    => (int) $entry['priority'],
			];
		}
		return $payload;
	}
	private static function match_label( string $object_type, $object_id ): string {
		if ( 'product' === $object_type ) {
			return __( 'Assigned to this product', 'blakol-configurator' );
		}
		if ( 'category' === $object_type || 'tag' === $object_type ) {
			$term = null === $object_id ? null : get_term( (int) $object_id );
			$name = $term instanceof \WP_Term ? $term->name : '';
			if ( '' === $name ) {
				return 'category' === $object_type
					? __( 'Category match', 'blakol-configurator' )
					: __( 'Tag match', 'blakol-configurator' );
			}
			return 'category' === $object_type
				/* translators: %s: product category name */
				? sprintf( __( 'Category: %s', 'blakol-configurator' ), $name )
				/* translators: %s: product tag name */
				: sprintf( __( 'Tag: %s', 'blakol-configurator' ), $name );
		}
		return __( 'Assigned to ALL products', 'blakol-configurator' );
	}
}
