<?php
/**
 * Enqueues the frontend script on product pages that have a FORM and inlines
 * the compiled FORM data it starts from.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Frontend;
use Blakol\Configurator\Compatibility\TranslatePress;
use Blakol\Configurator\Database\Cache;
use Blakol\Configurator\Database\Repository\FieldRepository;
use Blakol\Configurator\Database\Repository\StepRepository;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\Domain\Form;
use Blakol\Configurator\Domain\Step;
use Blakol\Configurator\FieldTypes\Concerns\HasOptions;
use Blakol\Configurator\FieldTypes\Free\DateField;
use Blakol\Configurator\FieldTypes\Free\FileUploadField;
use Blakol\Configurator\Helpers\Assets;
use Blakol\Configurator\Helpers\ExtensionKeys;
use Blakol\Configurator\I18n\Translator;
defined( 'ABSPATH' ) || exit;
final class ScriptLoader {
	public const HANDLE = 'blakol-cfw-frontend';
	public const LAYOUT_STYLE_HANDLE = 'blakol-cfw-layout';
	public const NOTICE_STYLE_HANDLE = 'blakol-cfw-notice';
	public const BOOT_GLOBAL = 'blakolCfwBoot';
	public const PUBLIC_PATH_GLOBAL = 'blakolCfwPublicPath';
	private const ENQUEUE_PRIORITY = 20;
	private string $plugin_file;
	private FormsForProductResolver $resolver;
	private FieldRepository $fields;
	private StepRepository $steps;
	private Cache $cache;
	private ?\Blakol\Configurator\FieldTypes\Registry $field_types;
	public function __construct(
		string $plugin_file,
		FormsForProductResolver $resolver,
		FieldRepository $fields,
		StepRepository $steps,
		Cache $cache,
		\Blakol\Configurator\Settings\SettingsRepository $settings,
		Translator $translator,
		?\Blakol\Configurator\FieldTypes\Registry $field_types = null
	) {
		$this->field_types = $field_types;
		$this->plugin_file = $plugin_file;
		$this->resolver    = $resolver;
		$this->fields      = $fields;
		$this->steps       = $steps;
		$this->cache       = $cache;
		$this->settings    = $settings;
		$this->translator  = $translator;
	}
	private Translator $translator;
	private \Blakol\Configurator\Settings\SettingsRepository $settings;
	public function register(): void {
		add_action( 'wp_enqueue_scripts', [ $this, 'maybe_enqueue' ], self::ENQUEUE_PRIORITY );
	}
	public function maybe_enqueue(): void {
		if ( ! function_exists( 'is_product' ) || ! is_product() ) {
			return;
		}
		$product_id = (int) get_the_ID();
		if ( $product_id <= 0 ) {
			return;
		}
		$forms = $this->resolver->resolve( $product_id );
		if ( empty( $forms ) ) {
			return;
		}
		$this->enqueue_bundle();
		$this->enqueue_form_styles( false );
		do_action( 'blakol_cfw_enqueue_product_page', $product_id, $forms, $this );
		$this->inline_boot_payload( $product_id, $forms );
	}
	public function enqueue_form_styles( bool $with_modal = true ): void {
		foreach ( self::form_style_sheets( $with_modal ) as $handle => $rel_no_ext ) {
			wp_enqueue_style(
				$handle,
				Assets::built_url( $this->plugin_file, $rel_no_ext, 'css' ),
				array(),
				null // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- the version is in the file name (Helpers\Assets).
			);
			wp_style_add_data( $handle, 'rtl', 'replace' );
		}
	}
	public static function form_style_sheets( bool $with_modal ): array {
		$sheets = array(
			self::LAYOUT_STYLE_HANDLE => 'assets/frontend/build/layout',
			self::NOTICE_STYLE_HANDLE => 'assets/frontend/build/notice',
		);
		return (array) apply_filters( 'blakol_cfw_form_style_sheets', $sheets, $with_modal );
	}
	public function enqueue_bundle(): void {
		$bundle = (string) apply_filters( 'blakol_cfw_frontend_bundle', 'assets/frontend/build/frontend' );
		wp_enqueue_script(
			self::HANDLE,
			Assets::built_url( $this->plugin_file, $bundle, 'js' ),
			Assets::deps( $this->plugin_file, $bundle ),
			null, // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- the version is in the file name (Helpers\Assets).
			true
		);
		$this->inline_public_path();
	}
	private function inline_public_path(): void {
		wp_add_inline_script(
			self::HANDLE,
			sprintf(
				'window.%s = %s;',
				self::PUBLIC_PATH_GLOBAL,
				wp_json_encode( plugins_url( 'assets/', $this->plugin_file ) )
			),
			'before'
		);
	}
	private function inline_boot_payload( int $product_id, array $forms ): void {
		$language = determine_locale();
		$compiled_forms = [];
		foreach ( $forms as $form ) {
			$compiled_forms[] = $this->compile_form( $form, $product_id, $language );
		}
		$payload = [
			'productId'      => $product_id,
			'product'        => $this->product_info( $product_id ),
			'livePrice'      => (bool) apply_filters( 'blakol_cfw_live_product_price', true, $product_id ),
			'priceSelectors' => $this->product_price_selectors( $product_id ),
			'language'       => $language,
			'context'        => $this->boot_context(
				$product_id,
				self::references_attribute_source( $compiled_forms )
			),
			'forms'          => $compiled_forms,
			'labels'         => self::frontend_labels(),
		];
		$upload = $this->upload_boot( $compiled_forms );
		if ( null !== $upload ) {
			$payload['upload'] = $upload;
		}
		$this->print_boot( $payload, 'product', $product_id );
	}
	public function print_boot( array $payload, string $page, int $product_id ): void {
		$filtered = apply_filters( 'blakol_cfw_boot_payload', $payload, $page, $product_id );
		if ( is_array( $filtered ) ) {
			$payload = $filtered;
		}
		$encoded = wp_json_encode( TranslatePress::clean( $payload ) );
		if ( false === $encoded ) {
			$encoded = '{}';
		}
		wp_add_inline_script(
			self::HANDLE,
			sprintf( 'window.%s = %s;', self::BOOT_GLOBAL, $encoded ),
			'before'
		);
	}
	public static function references_attribute_source( array $compiled_forms ): bool {
		if ( empty( $compiled_forms ) ) {
			return false;
		}
		$encoded = wp_json_encode( $compiled_forms );
		return is_string( $encoded ) && false !== strpos( $encoded, '__attribute_' );
	}
	public function boot_context( int $product_id = 0, bool $wants_attributes = false ): array {
		$static_attributes = $wants_attributes
			? \Blakol\Configurator\Helpers\ProductAttributes::for_product( $product_id )
			: array();
		$context = [
			'currency_rate'   => \Blakol\Configurator\Helpers\CurrencyConverter::current_rate(),
			'currency_format' => \Blakol\Configurator\Helpers\CurrencyFormat::params( $this->settings ),
			'variation_id'    => 0,
			'attributes'      => (object) $static_attributes,
		];
		return (array) apply_filters( 'blakol_cfw_boot_context', $context, $product_id );
	}
	private function upload_boot( array $compiled_forms ): ?array {
		if ( ! $this->has_upload_field( $compiled_forms ) ) {
			return null;
		}
		return array(
			'restBase' => esc_url_raw( rest_url( \Blakol\Configurator\Api\RestController::NAMESPACE ) ),
			'nonce'    => wp_create_nonce( 'wp_rest' ),
		);
	}
	private function has_upload_field( $node ): bool {
		if ( ! is_array( $node ) ) {
			return false;
		}
		if (
			isset( $node['type'] )
			&& is_string( $node['type'] )
			&& null !== $this->field_types
			&& $this->field_types->get( $node['type'] ) instanceof \Blakol\Configurator\FieldTypes\UploadFieldType
		) {
			return true;
		}
		foreach ( $node as $child ) {
			if ( is_array( $child ) && $this->has_upload_field( $child ) ) {
				return true;
			}
		}
		return false;
	}
	public function compile_form( Form $form, int $product_id, string $language ): array {
		$form_id = (int) $form->id();
		$version = $form->version();
		$cache_key = sprintf(
			'compiled:%d:v%d:lang_%s:product_%d',
			$form_id,
			$version,
			$language,
			$product_id
		);
		$payload = (array) $this->cache->get(
			$cache_key,
			function () use ( $form, $product_id, $language ): array {
				return $this->build_form_payload( $form, $product_id, $language );
			}
		);
		$payload  = $this->with_product_prices( $payload, $product_id );
		$filtered = apply_filters( 'blakol_cfw_compiled_form', $payload, $form, $product_id );
		return is_array( $filtered ) ? $filtered : $payload;
	}
	private function with_product_prices( array $payload, int $product_id ): array {
		$payload['productPrice']    = $this->product_price( $product_id );
		$payload['variationPrices'] = \Blakol\Configurator\Helpers\ProductInfo::variation_prices( $product_id );
		return $payload;
	}
	private function build_form_payload( Form $form, int $product_id, string $language ): array {
		$form_id = (int) $form->id();
		$defaults          = $this->settings->form_settings_defaults();
		$resolved_settings = array_replace_recursive( $defaults, $form->settings() );
		foreach ( ExtensionKeys::of( ExtensionKeys::SETTINGS ) as $key ) {
			unset( $resolved_settings[ $key ] );
		}
		$stored_mode  = $form->display_mode();
		$display_mode = Form::DISPLAY_MULTISTEP === $stored_mode
			? Form::DISPLAY_EMBEDDED
			: $stored_mode;
		$page_modes = (array) apply_filters( 'blakol_cfw_page_display_modes', [ Form::DISPLAY_EMBEDDED ] );
		if ( ! in_array( $display_mode, $page_modes, true ) ) {
			$display_mode = Form::DISPLAY_EMBEDDED;
		}
		$is_multistep = Form::DISPLAY_MULTISTEP === $stored_mode
			? true
			: ( isset( $resolved_settings['is_multistep'] )
				&& true === $resolved_settings['is_multistep'] );
		$compiled_fields = $this->compile_fields( $form_id );
		$payload = [
			'id'             => $form_id,
			'uuid'           => $form->uuid(),
			'name'           => $this->translator->translate_form_name( $form ),
			'slug'           => $form->slug(),
			'displayMode'    => $display_mode,
			'isMultistep'    => $is_multistep,
			'version'        => $form->version(),
			'settings'       => $resolved_settings,
			'productId'      => $product_id,
			'productPrice'   => $this->product_price( $product_id ),
			'fieldTemplates' => $this->field_templates_for( $compiled_fields ),
			'language'       => $language,
			'steps'          => $this->compile_steps( $form_id ),
			'fields'         => $compiled_fields,
			'values'         => (object) [],
		];
		$filtered = apply_filters( 'blakol_cfw_form_payload', $payload, $form, $product_id );
		return is_array( $filtered ) ? $filtered : $payload;
	}
	private function field_templates_for( array $compiled_fields ): object {
		$out = array();
		foreach ( $compiled_fields as $field ) {
			$type = isset( $field['type'] ) ? (string) $field['type'] : '';
			if ( '' === $type || isset( $out[ $type ] ) ) {
				continue;
			}
			$html = TemplateLocator::template_string( $type, 'fields' );
			if ( '' !== $html ) {
				$out[ $type ] = $html;
			}
		}
		return (object) $out;
	}
	private function product_price( int $product_id ): float {
		return \Blakol\Configurator\Helpers\ProductInfo::price( $product_id );
	}
	private function product_info( int $product_id ): array {
		return \Blakol\Configurator\Helpers\ProductInfo::info( $product_id );
	}
	private function product_price_selectors( int $product_id ): array {
		$defaults = array(
			'.summary .price',
			'.entry-summary .price',
			'.wp-block-woocommerce-product-price',
			'.wc-block-components-product-price',
			'p.price',
		);
		$selectors = apply_filters( 'blakol_cfw_product_price_selectors', $defaults, $product_id );
		if ( ! is_array( $selectors ) ) {
			return $defaults;
		}
		$clean = array();
		foreach ( $selectors as $selector ) {
			if ( is_string( $selector ) && '' !== trim( $selector ) ) {
				$clean[] = trim( $selector );
			}
		}
		return $clean;
	}
	private function compile_steps( int $form_id ): array {
		$steps   = $this->steps->find_by_form( $form_id );
		$payload = [];
		foreach ( $steps as $step ) {
			$payload[] = $this->compile_step( $step );
		}
		return $payload;
	}
	private function compile_step( Step $step ): array {
		return [
			'id'          => $step->id(),
			'key'         => $step->step_key(),
			'title'       => $this->translator->translate_step_title( $step ),
			'description' => $this->translator->translate_step_description( $step ),
			'navLabel'    => $this->translator->translate_step_nav_label( $step ),
			'sortOrder'   => $step->sort_order(),
		];
	}
	private function compile_fields( int $form_id ): array {
		$fields  = $this->fields->find_runtime_fields( $form_id );
		$payload = [];
		$page_types = array_flip(
			(array) apply_filters(
				'blakol_cfw_page_field_types',
				null === $this->field_types ? [] : array_keys( $this->field_types->all() )
			)
		);
		$kept = [];
		foreach ( $fields as $field ) {
			if ( ! isset( $page_types[ $field->field_type() ] ) ) {
				continue;
			}
			$compiled  = $this->compile_field( $field );
			$parent_id = $field->parent_field_id();
			if ( null !== $parent_id && ! isset( $kept[ (int) $parent_id ] ) ) {
				$compiled['parentFieldId'] = null;
			}
			$kept[ (int) $field->id() ] = true;
			$payload[]                  = $compiled;
		}
		return $payload;
	}
	private static function date_names(): array {
		$locale = $GLOBALS['wp_locale'] ?? null;
		if ( ! $locale instanceof \WP_Locale ) {
			return [];
		}
		$months       = [];
		$months_short = [];
		for ( $m = 1; $m <= 12; $m++ ) {
			$key            = str_pad( (string) $m, 2, '0', STR_PAD_LEFT );
			$months[]       = $locale->get_month( $key );
			$months_short[] = $locale->get_month_abbrev( $locale->get_month( $key ) );
		}
		$weekdays       = [];
		$weekdays_short = [];
		for ( $d = 0; $d <= 6; $d++ ) {
			$weekdays[]       = $locale->get_weekday( $d );
			$weekdays_short[] = $locale->get_weekday_abbrev( $locale->get_weekday( $d ) );
		}
		return [
			'months'        => $months,
			'monthsShort'   => $months_short,
			'weekdays'      => $weekdays,
			'weekdaysShort' => $weekdays_short,
		];
	}
	private function compile_field( Field $field ): array {
		$config = $field->config();
		unset( $config['places_api_key'], $config['places_debug'] );
		if ( in_array( $field->field_type(), array( 'date', 'date_range' ), true ) ) {
			$date_format              = DateField::resolve_display_format(
				$config['display_format'] ?? 'site'
			);
			$config['display_format'] = $date_format;
			if ( 1 === preg_match( '/[FMlD]/', $date_format ) ) {
				$config['display_names'] = self::date_names();
			}
		}
		$field_id = (int) $field->id();
		if ( isset( $config['options'] ) && $field_id > 0 ) {
			$extras_by_value = array();
			if ( is_array( $config['options'] ) ) {
				foreach ( $config['options'] as $orig ) {
					if ( ! is_array( $orig ) || ! isset( $orig['value'] ) ) {
						continue;
					}
					$orig_value = (string) $orig['value'];
					foreach ( array( 'image', 'color', 'html', 'class', 'description' ) as $extra_key ) {
						if ( ! empty( $orig[ $extra_key ] ) ) {
							$extras_by_value[ $orig_value ][ $extra_key ] = (string) $orig[ $extra_key ];
						}
					}
					if ( isset( $orig['layout_width'] ) && is_array( $orig['layout_width'] ) ) {
						$extras_by_value[ $orig_value ]['layout_width'] = $orig['layout_width'];
					}
					if ( isset( $orig['zero_price_label'] ) && is_string( $orig['zero_price_label'] ) ) {
						$extras_by_value[ $orig_value ]['zero_price_label'] = (string) $orig['zero_price_label'];
					}
				}
			}
			$translated_options = array();
			foreach ( self::translate_options( $config['options'] ) as $index => $option ) {
				$row = array(
					'value' => $option['value'],
					'label' => $this->translator->translate_field_option_label(
						$field_id,
						$index,
						$option['label']
					),
				);
				if ( isset( $extras_by_value[ (string) $option['value'] ] ) ) {
					$row += $extras_by_value[ (string) $option['value'] ];
				}
				$translated_options[] = $row;
			}
			$config['options'] = $translated_options;
		}
		if ( 'file' === $field->field_type() ) {
			$config['max_bytes'] = FileUploadField::max_bytes();
		}
		foreach ( ExtensionKeys::of( ExtensionKeys::PAGE_CONFIG ) as $key ) {
			unset( $config[ $key ] );
		}
		if ( isset( $config['options'] ) && is_array( $config['options'] ) ) {
			foreach ( $config['options'] as $i => $row ) {
				if ( is_array( $row ) ) {
					foreach ( ExtensionKeys::of( ExtensionKeys::PAGE_CONFIG_OPTION ) as $key ) {
						unset( $config['options'][ $i ][ $key ] );
					}
				}
			}
		}
		return [
			'id'            => $field->id(),
			'key'           => $field->field_key(),
			'type'          => $field->field_type(),
			'label'         => $this->translator->translate_field_label( $field ),
			'placeholder'   => $this->translator->translate_field_placeholder( $field ),
			'helpText'      => $this->translator->translate_field_help( $field ),
			'isRequired'    => $field->is_required(),
			'showLabel'     => $field->show_label(),
			'sortOrder'     => $field->sort_order(),
			'stepId'        => $field->step_id(),
			'parentFieldId' => $field->parent_field_id(),
			'config'        => $config,
			'pricing'       => $field->pricing(),
			'conditions'    => $field->conditions(),
		];
	}
	public static function frontend_labels(): array {
		$labels = array(
			'add_to_cart'          => __( 'Add to cart', 'blakol-configurator' ),
			'back'                 => __( 'Back', 'blakol-configurator' ),
			'next'                 => __( 'Next', 'blakol-configurator' ),
			'close'                => __( 'Close', 'blakol-configurator' ),
			/* translators: 1: position of the current step, 2: number of steps on the shopper's path. */
			'step_of'              => __( 'Step %1$s of %2$s', 'blakol-configurator' ),
			/* translators: %s: step number. */
			'step_n'               => __( 'Step %s', 'blakol-configurator' ),
			'progress_label'       => __( 'Form completion', 'blakol-configurator' ),
			/* translators: %s: the largest image size, e.g. "64 MB". */
			'file_too_large_image' => __( 'The image must be %s or smaller.', 'blakol-configurator' ),
			'file_bad_extension'   => __( 'Only JPG, PNG, GIF, or WebP images are allowed.', 'blakol-configurator' ),
			'uploading'            => __( 'Uploading…', 'blakol-configurator' ),
			'upload_failed'        => __( 'The upload could not be completed. Please try again.', 'blakol-configurator' ),
			'remove_file'          => __( 'Remove file', 'blakol-configurator' ),
			'choose_image'         => __( 'Choose an image', 'blakol-configurator' ),
			'choose_another_image' => __( 'Choose another image', 'blakol-configurator' ),
			/* translators: %s: maximum number of files, e.g. "5". */
			'file_too_many'        => __( 'You can upload at most %s files.', 'blakol-configurator' ),
			'notice_check_field'   => __( 'Please check the highlighted field.', 'blakol-configurator' ),
			/* translators: %d: number of fields to complete. */
			'notice_fix_many'      => __( 'Please complete the %d highlighted fields to continue.', 'blakol-configurator' ),
			/* translators: %s: comma-separated list of field names still to fill in. */
			'notice_fix_list'      => __( 'Still missing: %s.', 'blakol-configurator' ),
			/* translators: %s: comma-separated list of field names whose entry is invalid (out of range, malformed) rather than absent. */
			'notice_check_list'    => __( 'Please check: %s.', 'blakol-configurator' ),
			/* translators: %d: how many further fields are missing beyond the ones listed. */
			'notice_and_more'      => __( '%d more', 'blakol-configurator' ),
			/* translators: %s: field name. */
			'field_required_named' => __( '%s is required.', 'blakol-configurator' ),
			'field_required'       => __( 'This field is required.', 'blakol-configurator' ),
			'email_invalid'        => __( 'Please enter a valid email address.', 'blakol-configurator' ),
		);
		return (array) apply_filters( 'blakol_cfw_frontend_labels', $labels );
	}
	private static function translate_options( $options ): array {
		return ( new class() {
			use HasOptions {
				HasOptions::normalize_options as public expose;
			}
		} )->expose( $options );
	}
}
